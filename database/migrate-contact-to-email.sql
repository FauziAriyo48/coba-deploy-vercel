USE pendataan_umum;

ALTER TABLE entries
  CHANGE COLUMN contact email VARCHAR(120) NOT NULL;
