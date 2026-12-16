-- Generates 100 synthetic, rerunnable test records.
-- The .test email domain is reserved for examples.
INSERT INTO entries (id, name, email, notes)
SELECT
  CONCAT(
    '00000000-0000-4000-8000-',
    LPAD(LOWER(HEX(dummy_rows.number)), 12, '0')
  ),
  CONCAT('Data Dummy ', LPAD(dummy_rows.number, 3, '0')),
  CONCAT('dummy', LPAD(dummy_rows.number, 3, '0'), '@example.test'),
  CONCAT('Catatan dummy nomor ', LPAD(dummy_rows.number, 3, '0'))
FROM (
  SELECT tens.digit * 10 + units.digit + 1 AS number
  FROM (
    SELECT 0 AS digit UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL
    SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL
    SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9
  ) AS tens
  CROSS JOIN (
    SELECT 0 AS digit UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL
    SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL
    SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9
  ) AS units
) AS dummy_rows
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  email = VALUES(email),
  notes = VALUES(notes);
