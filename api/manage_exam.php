<?php
header('Content-Type: application/json');
require_once __DIR__ . '/../inc/db.php';
$input = json_decode(file_get_contents('php://input'), true);
if (!isset($input['action']) || !isset($input['id'])) { http_response_code(400); echo json_encode(['error'=>'Invalid payload']); exit; }
$action = $input['action'];
$id = (int)$input['id'];
if ($action === 'edit'){
    if (!isset($input['name'])) { http_response_code(400); echo json_encode(['error'=>'Name required']); exit; }
    $name = trim($input['name']); if ($name===''){ http_response_code(400); echo json_encode(['error'=>'Empty name']); exit; }
    $stmt = $pdo->prepare('UPDATE exams SET name = :name WHERE id = :id');
    $stmt->execute(['name'=>$name, 'id'=>$id]);
    echo json_encode(['success'=>true]); exit;
}
if ($action === 'delete'){
    // cascade delete: domains and questions are set to cascade in schema, so deleting exam will remove children
    $stmt = $pdo->prepare('DELETE FROM exams WHERE id = :id');
    $stmt->execute(['id'=>$id]);
    echo json_encode(['success'=>true]); exit;
}
http_response_code(400); echo json_encode(['error'=>'Unknown action']);
