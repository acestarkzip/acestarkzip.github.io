-- Apply only after staging validation. Existing user/session tables remain unchanged.
CREATE TABLE IF NOT EXISTS member_phone_identities (
  firebase_uid TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL UNIQUE REFERENCES user(id) ON DELETE CASCADE,
  phone_number TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK(length(phone_number)=13 AND substr(phone_number,1,5)='+8210' AND substr(phone_number,6) NOT GLOB '*[^0-9]*')
);
