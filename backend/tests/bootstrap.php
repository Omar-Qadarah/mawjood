<?php

use Tests\TestDatabaseLock;

require_once dirname(__DIR__).'/vendor/autoload.php';

TestDatabaseLock::acquireSuite();
