import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig(({mode}) => {
 const env = {...loadEnv(mode, process.cwd(), ''), ...process.env};
 const preview = ['deploy-preview','branch-deploy'].includes(env.CONTEXT || '');
 const url = preview ? env.PREVIEW_SUPABASE_URL : env.VITE_SUPABASE_URL;
 const key = preview ? env.PREVIEW_SUPABASE_PUBLISHABLE_KEY : env.VITE_SUPABASE_PUBLISHABLE_KEY;
 if (preview && (!url || !key || url === env.VITE_SUPABASE_URL)) throw new Error('Preview geblokkeerd: configureer een APARTE PREVIEW_SUPABASE_URL en PREVIEW_SUPABASE_PUBLISHABLE_KEY.');
 return {plugins:[react()], define:{'import.meta.env.VITE_SUPABASE_URL':JSON.stringify(url || ''),'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY':JSON.stringify(key || ''),'import.meta.env.VITE_APP_URL':JSON.stringify(env.VITE_APP_URL || (preview ? env.DEPLOY_PRIME_URL : env.URL) || '')}};
});
