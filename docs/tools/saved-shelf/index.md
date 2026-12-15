---
title: Personal Saved Shelf
description: Return to Reader bookmarks, devotional routines and favourite works saved in your browser.
robots: noindex,follow
search:
  exclude: true
---

# Personal Saved Shelf

Return to the passages, routines and works you saved. Reader bookmarks and routines are stored in this browser. My Favourites shows your work sync settings.

<!-- DHC_OFFLINE_SHELF -->

<div class="hdc-practice" data-saved-shelf hidden>
<h2>Reader bookmarks</h2>
<p data-shelf-bookmark-status role="status"></p>
<ul data-shelf-bookmarks></ul>
<p><a class="abp-btn" href="../../reader/">Open Sacred Reader</a></p>
<h2>Devotional routines</h2>
<p data-shelf-routine-status role="status"></p>
<ul data-shelf-routines></ul>
<div class="hdc-practice-controls"><a class="abp-btn" href="../../journeys/#saved-routine">Manage saved routines</a><a class="abp-btn" href="../my-devotional-routine/">Edit your daily checklist</a></div>
<h2>Favourite works</h2>
<p data-shelf-favourite-status role="status">Loading favourites…</p>
<ul data-shelf-favourites></ul>
<p><a class="abp-btn" href="../../favourites/">Manage My Favourites</a></p>
</div>

<noscript><p>Turn on JavaScript to see saved items here.</p></noscript>

<section class="hdc-practice" aria-labelledby="reader-backup-title" data-reader-backup hidden>
<h2 id="reader-backup-title">Take your Reader bookmarks and progress with you</h2>
<p>Download a JSON file with your Reader bookmarks, passages marked read and reading position. Keep this personal file somewhere private. Everything here is processed in your browser.</p>
<button type="button" data-backup-download>Download Reader backup</button>
<p>Choose a backup from this site to review a merge. Your current Reader choices take precedence.</p>
<label>Choose a Reader backup file <input type="file" accept=".json,application/json"></label>
<div data-backup-review hidden>
<p id="reader-backup-summary" data-backup-summary></p>
<div class="hdc-practice-controls">
<button type="button" data-backup-confirm aria-describedby="reader-backup-summary">Import reviewed changes</button>
<button type="button" data-backup-cancel>Cancel import</button>
</div>
</div>
<p data-backup-status role="status"></p>
</section>
