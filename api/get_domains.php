<?php
header('Content-Type: application/json');
require_once __DIR__ . '/../inc/db.php';
$exam_id = isset($_GET['exam_id']) ? (int)$_GET['exam_id'] : 0;
if (!$exam_id) { echo json_encode([]); exit; }
$stmt = $pdo->prepare('SELECT id, name FROM domains WHERE exam_id = :exam_id');
$stmt->execute(['exam_id'=>$exam_id]);
$rows = $stmt->fetchAll();
echo json_encode($rows);
