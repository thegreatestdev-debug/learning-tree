/*
FILE: js/core/supabase.js
PART: 1
PURPOSE: Creates the ONLY Supabase client in the whole project and exports it as `supabase`. Holds the two placeholders (SUPABASE_URL, SUPABASE_ANON_KEY) that the project owner fills in. Every other file imports the client from here and never calls createClient itself.
DEPENDS ON: Supabase JS client from the CDN (https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm)
USED BY: js/core/auth.js, js/core/guard.js, js/core/dashboard-page.js, and all Part 2 and Part 3 scripts that read or write data
*/

import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

// ---- FILL THESE IN (Supabase dashboard > Project Settings > API) ----
// SUPABASE_URL      looks like: https://abcdxyz.supabase.co
// SUPABASE_ANON_KEY the "anon" / "public" key. NEVER paste the "service_role" key here.
const SUPABASE_URL = "https://gamiszfxjramxpcitbxt.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_7cb6CPCuJIAYCC0hYo3DXw_6M0mylkZ";
// --------------------------------------------------------------------

// Fail early with a clear message if the placeholders were not replaced.
 if (SUPABASE_URL.includes("https://gamiszfxjramxpcitbxt.supabase.co") || SUPABASE_ANON_KEY === "sb_publishable_7cb6CPCuJIAYCC0hYo3DXw_6M0mylkZ") {
    "supabase.js: set SUPABASE_URL and SUPABASE_ANON_KEY in js/core/supabase.js before using the app.";
}

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);