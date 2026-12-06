<?php
// Copy OUTSIDE the site's document root as rating-sync-config.php.
// Generate once with: php -r "echo password_hash('your-maintenance-password', PASSWORD_DEFAULT), PHP_EOL;"
return [
    'password_hash' => 'REPLACE_WITH_PASSWORD_HASH',
];
