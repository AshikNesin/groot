import { defineConfig } from 'vite-plus';
export default defineConfig({test:{include:['tests/server/prisma/schema-parity.test.ts'],environment:'node'}});
