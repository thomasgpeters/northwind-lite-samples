<?php
// Copyright (c) 2026 Imagery Business Systems, LLC.
// SPDX-License-Identifier: MIT
declare(strict_types=1);

namespace Northwind;

use PDO;

/** A mistake of the person, with a sentence for them. */
final class NotAllowed extends \RuntimeException
{
}

/**
 * The SQLite file of the order desk. Lite conventions: it is in DATA_DIR (/data in VCP's container; ./data by hand).
 * The rules of the stock are triggers in the database (data/purchasing.sql), the same file in every language version.
 */
final class Database
{
    /** Parents first, because of the references between the tables. */
    private const TABLES = ['categories', 'suppliers', 'shippers', 'employees', 'customers', 'products', 'orders', 'orderdetails'];

    public static function folder(): string
    {
        $dir = getenv('DATA_DIR');
        if ($dir !== false && $dir !== '') {
            return $dir;
        }
        return is_dir('/data') ? '/data' : dirname(__DIR__) . '/data';
    }

    public static function sql(string $name): string
    {
        return (string) file_get_contents(dirname(__DIR__) . '/data/' . $name);
    }

    public static function connect(): PDO
    {
        $db = new PDO('sqlite:' . self::folder() . '/northwind.db', null, null, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        ]);
        $db->exec('PRAGMA foreign_keys = ON');
        $db->exec('PRAGMA busy_timeout = 5000');       // the server has several workers
        return $db;
    }

    /** The first start: the schema, the data, the purchasing rules. A database of version 1 gets purchasing once. */
    public static function open(): void
    {
        if (!is_dir(self::folder())) {
            mkdir(self::folder(), 0775, true);
        }
        // The server runs several workers: one at a time makes the database
        $lock = fopen(self::folder() . '/northwind.lock', 'c');
        flock($lock, LOCK_EX);
        try {
            $db = self::connect();
            $db->exec('PRAGMA journal_mode = WAL');
            $version = (int) $db->query('PRAGMA user_version')->fetchColumn();
            if ($version === 0) {
                self::fill($db);
            } elseif ($version === 1) {
                self::addPurchasing($db);
                $db->exec('PRAGMA user_version = 2');
            }
        } finally {
            flock($lock, LOCK_UN);
            fclose($lock);
        }
    }

    private static function addPurchasing(PDO $db): void
    {
        $db->exec(self::sql('purchasing.sql'));
        $db->exec(self::sql('after_load.sql'));
    }

    /** The Northwind orders end on 6 May 1998. They are moved so that they end today, and the desk looks at work. */
    private static function fill(PDO $db): void
    {
        $tables = json_decode(self::sql('northwind.json'), true, 512, JSON_THROW_ON_ERROR);
        $at = array_search('orderdate', $tables['orders']['columns'], true);
        $last = max(array_map(fn ($row) => (string) $row[$at], $tables['orders']['rows']));
        $days = (int) (new \DateTimeImmutable($last))->diff(new \DateTimeImmutable('today'))->format('%r%a');
        $db->exec(self::sql('schema.sql'));
        $db->beginTransaction();                       // the data goes in as one transaction
        foreach (self::TABLES as $name) {
            $columns = $tables[$name]['columns'];
            $marks = array_map(fn ($c) => str_ends_with($c, 'date') ? "date(?, '{$days} days')" : '?', $columns);
            $insert = $db->prepare("INSERT INTO {$name} (" . implode(', ', $columns) . ') VALUES (' . implode(', ', $marks) . ')');
            foreach ($tables[$name]['rows'] as $row) {
                $insert->execute($row);
            }
        }
        $db->commit();
        self::addPurchasing($db);
        $db->exec('PRAGMA user_version = 2');
    }
}
