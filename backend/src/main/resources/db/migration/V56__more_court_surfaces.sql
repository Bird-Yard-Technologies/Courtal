-- The surfaces of padel, football, volleyball and basketball courts, next to the three tennis ones (COURTAL-241).
ALTER TABLE managed_courts DROP CONSTRAINT managed_courts_surface_check;

ALTER TABLE managed_courts ADD CONSTRAINT managed_courts_surface_check
    CHECK (surface IN ('clay', 'hard', 'grass', 'artificial_grass', 'parquet', 'asphalt', 'sand'));
