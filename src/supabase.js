import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = "https://nakmeascllbwnyyutptx.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5ha21lYXNjbGxid255eXV0cHR4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODUzODI0ODQsImV4cCI6MjEwMDk1ODQ4NH0.yGHJrb_4n0IvaU8753yl7h2wM6edvcUOH1wAmj5lCow";

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
