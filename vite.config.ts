import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { localApi } from './dev/localApi.ts'

// GitHub Pages처럼 하위 주소에 올릴 때는 GALLAE_BASE=/gallae/ 로 빌드한다.
export default defineConfig(({ mode }) => ({
  base: process.env.GALLAE_BASE ?? '/',
  plugins: [react(), localApi(loadEnv(mode, process.cwd(), 'DEV_'))],
  server: { port: 5183, strictPort: true },
}))
