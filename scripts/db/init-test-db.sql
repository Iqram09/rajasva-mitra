-- Separate databases so automated tests never touch the demo data:
--   rajasva_mitra_test : integration tests (Vitest)
--   rajasva_mitra_e2e  : end-to-end tests (Playwright)
CREATE DATABASE rajasva_mitra_test OWNER rajasva;
CREATE DATABASE rajasva_mitra_e2e OWNER rajasva;
