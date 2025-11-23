<?php
header('Content-Type: application/json');
require_once __DIR__ . '/../inc/db.php';
$domain_id = isset($_GET['domain_id']) ? (int)$_GET['domain_id'] : 0;
if (!$domain_id) { echo json_encode([]); exit; }
$stmt = $pdo->prepare('SELECT id, text FROM questions WHERE domain_id = :domain_id ORDER BY id DESC');
$stmt->execute(['domain_id'=>$domain_id]);
$rows = $stmt->fetchAll();
echo json_encode($rows);
