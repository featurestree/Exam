<?php
header('Content-Type: application/json');
require_once __DIR__ . '/../inc/db.php';
$input = json_decode(file_get_contents('php://input'), true);
if (!isset($input['action'])){ http_response_code(400); echo json_encode(['error'=>'Missing action']); exit; }
$action = $input['action'];
try{
    if ($action === 'delete'){
        if (!isset($input['id'])){ http_response_code(400); echo json_encode(['error'=>'Missing passage id']); exit; }
        $id = (int)$input['id'];
        $stmt = $pdo->prepare('DELETE FROM passages WHERE id = :id');
        $stmt->execute(['id'=>$id]);
        echo json_encode(['success'=>true]);
        exit;
    }
    if ($action === 'edit'){
        if (!isset($input['id']) || !isset($input['title']) || !isset($input['content'])){ http_response_code(400); echo json_encode(['error'=>'Missing fields']); exit; }
        $id = (int)$input['id'];
        $title = trim($input['title']); $content = trim($input['content']);
        $stmt = $pdo->prepare('UPDATE passages SET title = :title, content = :content WHERE id = :id');
        $stmt->execute(['title'=>$title, 'content'=>$content, 'id'=>$id]);
        echo json_encode(['success'=>true]);
        exit;
    }
    http_response_code(400); echo json_encode(['error'=>'Unknown action']);
}catch(Exception $e){ http_response_code(500); echo json_encode(['error'=>'Server error: '.$e->getMessage()]); }
