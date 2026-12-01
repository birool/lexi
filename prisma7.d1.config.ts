import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma-d1/schema.prisma",
  migrations: {
    path: "prisma-d1/migrations",
  },
  datasource: {
    url: "file:./prisma-d1/local.db",
  },
});