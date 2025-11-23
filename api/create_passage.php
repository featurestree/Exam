<?php
header('Content-Type: application/json');
require_once __DIR__ . '/../inc/db.php';
$input = json_decode(file_get_contents('php://input'), true);
if (!isset($input['domain_id']) || !isset($input['title']) || !isset($input['content'])){
    http_response_code(400);
    echo json_encode(['error'=>'Invalid payload']); exit;
}
$domain_id = (int)$input['domain_id'];
$title = trim($input['title']);
$content = trim($input['content']);
if ($title === '' || $content === ''){ http_response_code(400); echo json_encode(['error'=>'Missing fields']); exit; }
try{
    $stmt = $pdo->prepare('INSERT INTO passages (domain_id, title, content) VALUES (:domain_id, :title, :content)');
    $stmt->execute(['domain_id'=>$domain_id, 'title'=>$title, 'content'=>$content]);
    $id = $pdo->lastInsertId();
    echo json_encode(['id'=>$id]);
}catch(Exception $e){ http_response_code(500); echo json_encode(['error'=>'Failed to save passage: '.$e->getMessage()]); }
