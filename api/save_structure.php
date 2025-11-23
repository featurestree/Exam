<?php
header('Content-Type: application/json');
require_once __DIR__ . '/../inc/db.php';
$input = json_decode(file_get_contents('php://input'), true);
if (!isset($input['exam_id']) || !isset($input['domains']) || !is_array($input['domains'])) {
    http_response_code(400);
    echo json_encode(['error' => 'Invalid payload']);
    exit;
}
$exam_id = (int)$input['exam_id'];
$domains = $input['domains'];

// Server-side validation: top-level sum
$topSum = 0;
foreach ($domains as $d) {
    $topSum += isset($d['percentage']) ? (int)$d['percentage'] : 0;
}
if ($topSum !== 100) {
    http_response_code(400);
    echo json_encode(['error' => 'Top-level domain percentages must sum to 100. Current sum: ' . $topSum]);
    exit;
}
// Check subdomain sums
foreach ($domains as $d) {
    if (!empty($d['subdomains']) && is_array($d['subdomains'])) {
        $subSum = 0;
        foreach ($d['subdomains'] as $sd) {
            $subSum += isset($sd['percentage']) ? (int)$sd['percentage'] : 0;
        }
        $parentPct = isset($d['percentage']) ? (int)$d['percentage'] : 0;
        if ($subSum !== $parentPct) {
            http_response_code(400);
            echo json_encode(['error' => "Subdomains of domain '{$d['name']}' must sum to its percentage ({$parentPct}). Current sub-sum: {$subSum}"]); 
            exit;
        }
    }
}

$pdo->beginTransaction();
try {
    // Gather existing domain ids for this exam
    $existingStmt = $pdo->prepare('SELECT id FROM domains WHERE exam_id = :exam_id');
    $existingStmt->execute(['exam_id' => $exam_id]);
    $existingRows = $existingStmt->fetchAll(PDO::FETCH_COLUMN);
    $existingIds = array_map('intval', $existingRows ?: []);

    $processedIds = [];

    // prepare statements
    $insertStmt = $pdo->prepare('INSERT INTO domains (exam_id, name, percentage, parent_id, sort_order) VALUES (:exam_id, :name, :percentage, :parent_id, :sort_order)');
    $updateStmt = $pdo->prepare('UPDATE domains SET name = :name, percentage = :percentage, parent_id = :parent_id, sort_order = :sort_order WHERE id = :id AND exam_id = :exam_id');

    foreach ($domains as $dIndex => $domain) {
        $dId = isset($domain['id']) && $domain['id'] ? (int)$domain['id'] : null;
        $name = $domain['name'] ?? '';
        $percentage = isset($domain['percentage']) ? (int)$domain['percentage'] : 0;
        $sort_order = isset($domain['sort_order']) ? (int)$domain['sort_order'] : $dIndex;

        if ($dId) {
            // update
            $updateStmt->execute(['name'=>$name,'percentage'=>$percentage,'parent_id'=>null,'sort_order'=>$sort_order,'id'=>$dId,'exam_id'=>$exam_id]);
            $parentId = $dId;
            $processedIds[] = $dId;
        } else {
            // insert
            $insertStmt->execute(['exam_id'=>$exam_id,'name'=>$name,'percentage'=>$percentage,'parent_id'=>null,'sort_order'=>$sort_order]);
            $parentId = (int)$pdo->lastInsertId();
            $processedIds[] = $parentId;
        }

        // handle subdomains
        if (!empty($domain['subdomains']) && is_array($domain['subdomains'])) {
            foreach ($domain['subdomains'] as $sIndex => $sd) {
                $sdId = isset($sd['id']) && $sd['id'] ? (int)$sd['id'] : null;
                $sdName = $sd['name'] ?? '';
                $sdPct = isset($sd['percentage']) ? (int)$sd['percentage'] : 0;
                $sdSort = isset($sd['sort_order']) ? (int)$sd['sort_order'] : $sIndex;
                if ($sdId) {
                    $updateStmt->execute(['name'=>$sdName,'percentage'=>$sdPct,'parent_id'=>$parentId,'sort_order'=>$sdSort,'id'=>$sdId,'exam_id'=>$exam_id]);
                    $processedIds[] = $sdId;
                } else {
                    $insertStmt->execute(['exam_id'=>$exam_id,'name'=>$sdName,'percentage'=>$sdPct,'parent_id'=>$parentId,'sort_order'=>$sdSort]);
                    $newSdId = (int)$pdo->lastInsertId();
                    $processedIds[] = $newSdId;
                }
            }
        }
    }

    // delete domains that existed but were not processed
    $toDelete = array_diff($existingIds, $processedIds);
    if (count($toDelete)>0){
        // safe delete
        $in = implode(',', array_map('intval', $toDelete));
        $delStmt = $pdo->prepare("DELETE FROM domains WHERE id IN ($in)");
        $delStmt->execute();
    }

    $pdo->commit();
    echo json_encode(['success' => true]);
} catch (Exception $e) {
    $pdo->rollBack();
    http_response_code(500);
    echo json_encode(['error' => $e->getMessage()]);
}
