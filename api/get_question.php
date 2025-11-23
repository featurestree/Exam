<?php
header('Content-Type: application/json');
require_once __DIR__ . '/../inc/db.php';
if (!isset($_GET['id'])){ http_response_code(400); echo json_encode(['error'=>'Missing id']); exit; }
$id = (int)$_GET['id'];
$qstmt = $pdo->prepare('SELECT id, domain_id, passage_id, text, type FROM questions WHERE id = :id');
$qstmt->execute(['id'=>$id]);
$q = $qstmt->fetch(); if (!$q){ http_response_code(404); echo json_encode(['error'=>'Not found']); exit; }
// fetch options if mcq
$result = ['id'=>$q['id'],'domain_id'=>$q['domain_id'],'passage_id'=>$q['passage_id'],'text'=>$q['text'],'type'=>$q['type']];
if ($q['type'] === 'single' || $q['type'] === 'multiple'){
    $opts = $pdo->prepare('SELECT id, text, is_correct FROM question_options WHERE question_id = :qid ORDER BY id');
    $opts->execute(['qid'=>$id]);
    $result['options'] = $opts->fetchAll();
}
echo json_encode($result);
