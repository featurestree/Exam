<?php
// Simple single-page interface
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Exam Builder</title>
  <link rel="stylesheet" href="assets/style.css">
</head>
<body>
  <div class="container">
    <h1>Exam Builder</h1>
    <div class="dashboard">
      <div class="column">
        <div id="step-1" class="card">
          <h2>Create Exam</h2>
          <input id="exam-name" placeholder="Exam name">
          <button id="create-exam">Create Exam</button>
        </div>

        <div id="step-2" class="card hidden">
          <h2>Domains for: <span id="exam-title"></span></h2>
          <label>How many domains? <input id="domains-count" type="number" min="1" value="1"></label>
          <button id="create-domains">Create Domain Inputs</button>
          <div id="domains-list"></div>
        </div>
      </div>
      <div class="column">
        <div id="view-all" class="card hidden">
          <h2>All Exams / Domains / Questions</h2>
          <button id="refresh-structure" class="small">Refresh</button>
          <div id="all-structure">Loading...</div>
        </div>
      </div>
    </div>

    <div id="delete-modal-overlay" class="modal-overlay hidden">
      <div id="delete-modal" class="modal">
        <h3>Confirm Deletion</h3>
        <p id="delete-modal-message">Are you sure you want to delete this question?</p>
        <div class="modal-actions">
          <button id="delete-modal-cancel" class="small">Cancel</button>
          <button id="delete-modal-confirm" class="small danger">Delete Permanently</button>
        </div>
      </div>
    </div>

    <div id="structure-editor" class="card hidden">
      <h2>Exam Structure Editor</h2>
      <div id="structure-editor-header"></div>
      <div id="structure-tree"></div>
      <div style="margin-top:12px">
        <button id="structure-save" class="small">Save Changes</button>
        <button id="structure-cancel" class="small">Close</button>
      </div>
    </div>

    <div id="messages"></div>
  </div>

  <script src="assets/script.js"></script>
</body>
</html>
