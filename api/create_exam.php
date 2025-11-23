<?php
header('Content-Type: application/json');
require_once __DIR__ . '/../inc/db.php';
$input = json_decode(file_get_contents('php://input'), true);
if (!isset($input['name']) || trim($input['name']) === '') {
    http_response_code(400);
    echo json_encode(['error' => 'Name required']);
    exit;
}
$name = trim($input['name']);
$stmt = $pdo->prepare('INSERT INTO exams (name) VALUES (:name)');
$stmt->execute(['name' => $name]);
$id = $pdo->lastInsertId();
echo json_encode(['id' => (int)$id, 'name' => $name]);
