<?php
header('Content-Type: application/json');
require_once __DIR__ . '/../inc/db.php';
// Return exams with domains (including subdomains), passages and questions
$exStmt = $pdo->query('SELECT id, name FROM exams ORDER BY id DESC');
$exams = $exStmt->fetchAll();
$result = [];
foreach ($exams as $ex) {
    $examId = (int)$ex['id'];
    // fetch domains for this exam
    $dstmt = $pdo->prepare('SELECT id, name, percentage, parent_id FROM domains WHERE exam_id = :exam_id ORDER BY id');
    $dstmt->execute(['exam_id' => $examId]);
    $domains = $dstmt->fetchAll();
    // map domains by id and by parent
    $byId = [];
    $children = [];
    $domainIds = [];
    foreach ($domains as $d) {
        $byId[$d['id']] = ['id'=>$d['id'],'name'=>$d['name'],'percentage'=>(int)$d['percentage'],'parent_id'=>$d['parent_id'],'subdomains'=>[],'questions'=>[],'passages'=>[]];
        $domainIds[] = $d['id'];
        $pid = $d['parent_id'];
        if ($pid) {
            if (!isset($children[$pid])) $children[$pid] = [];
            $children[$pid][] = $d['id'];
        }
    }
    // attach subdomains
    foreach ($byId as $id => &$d) {
        if (isset($children[$id])){
            foreach ($children[$id] as $cid) {
                $d['subdomains'][] = $byId[$cid];
            }
        }
    }
    unset($d);
    // fetch passages for domains
    $passages = [];
    if (count($domainIds)>0){
        $in = implode(',', array_map('intval', $domainIds));
        $pstmt = $pdo->query("SELECT id, domain_id, title, content FROM passages WHERE domain_id IN ($in) ORDER BY id DESC");
        $prows = $pstmt->fetchAll();
        foreach($prows as $pr) {
            $passages[$pr['domain_id']][] = ['id'=>$pr['id'],'title'=>$pr['title'],'content'=>$pr['content'],'questions'=>[]];
        }
    }
    // fetch questions for all domain ids
    $questions = [];
    if (count($domainIds)>0){
        $in = implode(',', array_map('intval', $domainIds));
        $qstmt = $pdo->query("SELECT q.id, q.domain_id, q.passage_id, q.text, q.type FROM questions q WHERE q.domain_id IN ($in) ORDER BY q.id DESC");
        $qrows = $qstmt->fetchAll();
        // fetch options for MCQs
        $questionOptions = [];
        if (count($qrows)>0){
            $qIds = implode(',', array_map(function($r){ return (int)$r['id']; }, $qrows));
            $optsStmt = $pdo->query("SELECT id, question_id, text, is_correct FROM question_options WHERE question_id IN ($qIds) ORDER BY id");
            $opts = $optsStmt->fetchAll();
            foreach($opts as $o) {
                $questionOptions[$o['question_id']][] = ['id'=>$o['id'],'text'=>$o['text'],'is_correct'=>(int)$o['is_correct']];
            }
        }

        foreach ($qrows as $qr) {
            $q = ['id'=>$qr['id'],'text'=>$qr['text'],'type'=>$qr['type']];
            if (isset($questionOptions[$qr['id']])) $q['options'] = $questionOptions[$qr['id']];
            if ($qr['passage_id']){
                // attach to passage
                $passageId = $qr['passage_id'];
                if (isset($passages[$qr['domain_id']])){
                    foreach ($passages[$qr['domain_id']] as &$p){ if ($p['id']==$passageId){ $p['questions'][] = $q; break; } }
                    unset($p);
                }
            } else {
                $questions[$qr['domain_id']][] = $q;
            }
        }
    }
    // assign questions and passages to domains
    $topDomains = [];
    foreach ($byId as $id => $d) {
        // attach questions
        if (isset($questions[$id])) $d['questions'] = $questions[$id];
        if (isset($passages[$id])) $d['passages'] = $passages[$id];
        if (empty($d['parent_id'])) {
            $topDomains[] = $d;
        }
    }
    $result[] = ['id'=>$examId, 'name'=>$ex['name'], 'domains'=>$topDomains];
}

echo json_encode($result);
