-- Runs once, when the database volume is first created.
-- The main database (cyberhunt) is created by POSTGRES_DB; this adds the E2E test database.
CREATE DATABASE cyberhunt_test OWNER cyberhunt;
