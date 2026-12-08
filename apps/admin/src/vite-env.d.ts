/// <reference types="vite/client" />
interface ImportMetaEnv { readonly VITE_API_URL?: string; readonly VITE_ADMIN_URL?: string; readonly VITE_STORE_URL?: string; readonly VITE_SOCKET_URL?: string }
interface ImportMeta { readonly env: ImportMetaEnv }
interface Window { webkitSpeechRecognition?: any; SpeechRecognition?: any }
