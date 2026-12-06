-- Apply only to the newly created empty sssrobotics-staging-members database.
CREATE TABLE IF NOT EXISTS staging_environment (id INTEGER PRIMARY KEY CHECK (id = 1), value TEXT NOT NULL);
INSERT OR IGNORE INTO staging_environment(id,value) VALUES (1,'sssrobotics-staging-members-v1');
