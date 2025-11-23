<?php
header('Content-Type: application/json');
require_once __DIR__ . '/../inc/db.php';
$input = json_decode(file_get_contents('php://input'), true);
if (!isset($input['action']) || !isset($input['id'])) { http_response_code(400); echo json_encode(['error'=>'Invalid payload']); exit; }

$action = $input['action'];
$id = (int)$input['id'];
if ($action === 'edit'){
    if (!isset($input['text'])) { http_response_code(400); echo json_encode(['error'=>'Text required']); exit; }
    $text = trim($input['text']); if ($text===''){ http_response_code(400); echo json_encode(['error'=>'Empty text']); exit; }
    try{
        $pdo->beginTransaction();
        $stmt = $pdo->prepare('UPDATE questions SET text = :text WHERE id = :id');
        $stmt->execute(['text'=>$text, 'id'=>$id]);
        // if options provided, replace existing options
        if (isset($input['options']) && is_array($input['options'])){
            $del = $pdo->prepare('DELETE FROM question_options WHERE question_id = :qid');
            $del->execute(['qid'=>$id]);
            $ins = $pdo->prepare('INSERT INTO question_options (question_id, text, is_correct) VALUES (:qid, :text, :is_correct)');
            foreach($input['options'] as $opt){
                $ot = trim($opt['text']); if ($ot === '') continue;
                $oc = !empty($opt['is_correct']) ? 1 : 0;
                $ins->execute(['qid'=>$id, 'text'=>$ot, 'is_correct'=>$oc]);
            }
        }
        $pdo->commit();
        echo json_encode(['success'=>true]);
        exit;
    }catch(Exception $e){ if ($pdo->inTransaction()) $pdo->rollBack(); http_response_code(500); echo json_encode(['error'=>'Failed to update: '.$e->getMessage()]); exit; }
}
if ($action === 'delete'){
    $stmt = $pdo->prepare('DELETE FROM questions WHERE id = :id');
    $stmt->execute(['id'=>$id]);
    echo json_encode(['success'=>true]);
    exit;
}
http_response_code(400); echo json_encode(['error'=>'Unknown action']);
