<?php
header('Content-Type: application/json');
require_once __DIR__ . '/../inc/db.php';
$input = json_decode(file_get_contents('php://input'), true);
if (!isset($input['text']) || (!isset($input['domain_id']) && !isset($input['passage_id']))) {
    http_response_code(400);
    echo json_encode(['error'=>'Invalid payload']); exit;
}
$text = trim($input['text']);
if ($text === '') { http_response_code(400); echo json_encode(['error'=>'Empty text']); exit; }

$passage_id = isset($input['passage_id']) && $input['passage_id'] ? (int)$input['passage_id'] : null;
$domain_id = isset($input['domain_id']) && $input['domain_id'] ? (int)$input['domain_id'] : null;

// if passage_id provided, derive domain_id from passages table
if ($passage_id && !$domain_id){
    $pstmt = $pdo->prepare('SELECT domain_id FROM passages WHERE id = :id');
    $pstmt->execute(['id'=>$passage_id]);
    $prow = $pstmt->fetch();
    if (!$prow){ http_response_code(400); echo json_encode(['error'=>'Invalid passage id']); exit; }
    $domain_id = (int)$prow['domain_id'];
}

if (!$domain_id){ http_response_code(400); echo json_encode(['error'=>'Missing domain']); exit; }
$type = isset($input['type']) ? $input['type'] : 'text';

try{
    $pdo->beginTransaction();
    $stmt = $pdo->prepare('INSERT INTO questions (domain_id, passage_id, text, type) VALUES (:domain_id, :passage_id, :text, :type)');
    $stmt->execute(['domain_id'=>$domain_id, 'passage_id'=>$passage_id, 'text'=>$text, 'type'=>$type]);
    $id = $pdo->lastInsertId();
    // handle options if provided
    if (($type === 'single' || $type === 'multiple') && isset($input['options']) && is_array($input['options'])){
        $optStmt = $pdo->prepare('INSERT INTO question_options (question_id, text, is_correct) VALUES (:question_id, :text, :is_correct)');
        foreach($input['options'] as $opt){
            $t = trim($opt['text']);
            $c = !empty($opt['is_correct']) ? 1 : 0;
            if ($t === '') continue;
            $optStmt->execute(['question_id'=>$id, 'text'=>$t, 'is_correct'=>$c]);
        }
    }
    $pdo->commit();
    echo json_encode(['id'=>$id, 'domain_id'=>$domain_id, 'passage_id'=>$passage_id, 'type'=>$type]);
}catch(Exception $e){
    if ($pdo->inTransaction()) $pdo->rollBack();
    http_response_code(500);
    echo json_encode(['error'=>'Failed to save question: '.$e->getMessage()]);
}
