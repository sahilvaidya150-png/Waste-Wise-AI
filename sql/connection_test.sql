CREATE DATABASE IF NOT EXISTS wastewise_connection_test;
USE wastewise_connection_test;

CREATE TABLE IF NOT EXISTS connection_test (
    id INT NOT NULL PRIMARY KEY,
    message VARCHAR(100) NOT NULL
);

INSERT IGNORE INTO connection_test (id, message)
VALUES
    (1, 'MySQL connection successful'),
    (2, 'SQLTools can run queries');

SELECT id, message
FROM connection_test
ORDER BY id;