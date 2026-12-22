UPDATE categories
SET color = CASE lower(color)
  WHEN '#2359f6' THEN '#d51b34'
  WHEN '#684bf3' THEN '#be304b'
  WHEN '#007982' THEN '#a92b40'
  WHEN '#445a71' THEN '#86515a'
  WHEN '#273c89' THEN '#991e34'
END
WHERE lower(color) IN ('#2359f6', '#684bf3', '#007982', '#445a71', '#273c89');
