/*
FILE: js/core/auth.js
PART: 1
PURPOSE: All sign-up, sign-in, sign-out and "who is logged in" logic in one place. Exports signUp, signIn, signOut, getCurrentUser and getRole. Sign-up never sends a role: the database trigger always creates new profiles as 'student'.
DEPENDS ON: js/core/supabase.js
USED BY: js/core/guard.js, js/core/ui.js, js/core/signup-page.js, js/core/login-page.js, js/core/dashboard-page.js, and Part 2 / Part 3 scripts that need the current user
*/

import { supabase } from "./supabase.js";

// Role is cached per page load so we don't query the database repeatedly.
let cachedRole = null;
let cachedRoleUserId = null;

// Turns Supabase error messages into short, plain messages for students.
function friendlyMessage(error) {
  const text = String((error && error.message) || "").toLowerCase();
  if (text.includes("invalid login credentials")) return "Wrong email or password.";
  if (text.includes("already registered")) return "An account with this email already exists.";
  if (text.includes("password should be at least")) return "Password is too short. Use at least 6 characters.";
  if (text.includes("email not confirmed")) return "Please confirm your email first. Check your inbox.";
  if (text.includes("rate limit") || text.includes("too many")) return "Too many attempts. Wait a minute and try again.";
  if (text.includes("failed to fetch") || text.includes("network")) return "No internet connection. Check your data and try again.";
  if (text.includes("invalid") && text.includes("email")) return "Please enter a valid email address.";
  return (error && error.message) || "Something went wrong. Please try again.";
}

/**
 * Create a new account. The role is NOT sent from here: the database
 * trigger creates the profiles row with role 'student'.
 * Returns { user, needsConfirmation }. Throws Error with a friendly message.
 */
export async function signUp(email, password, name) {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { name } }
  });
  if (error) throw new Error(friendlyMessage(error));

  // With email confirmation on, an existing email returns a user with no identities.
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    throw new Error("An account with this email already exists.");
  }

  return { user: data.user, needsConfirmation: !data.session };
}

/** Log in with email and password. Returns the user. Throws Error with a friendly message. */
export async function signIn(email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw new Error(friendlyMessage(error));
  cachedRole = null;
  cachedRoleUserId = null;
  return data.user;
}

/** Log out and clear the cached role. */
export async function signOut() {
  const { error } = await supabase.auth.signOut();
  cachedRole = null;
  cachedRoleUserId = null;
  if (error) throw new Error(friendlyMessage(error));
}

/** Returns the logged-in user, or null. Reads the saved session (fast, no network call). */
export async function getCurrentUser() {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session) return null;
  return data.session.user;
}

/** Returns 'student' | 'lecturer' | 'admin' for the logged-in user, or null if not logged in. */
export async function getRole() {
  const user = await getCurrentUser();
  if (!user) return null;
  if (cachedRole && cachedRoleUserId === user.id) return cachedRole;

  const { data, error } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (error || !data) return null;
  cachedRole = data.role;
  cachedRoleUserId = user.id;
  return cachedRole;
}