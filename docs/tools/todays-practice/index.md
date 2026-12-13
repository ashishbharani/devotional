---
title: Today’s Practice
description: Choose a quiet devotional practice for the time you have, without an account or a timer.
---

# Today’s Practice

Choose a starting point for the time you have. These are suggestions, not instructions for a particular observance. Take as long as you wish.

<style>
#practice-time-picker[hidden], [data-practice-duration][hidden], #practice-time-links[hidden] { display: none !important; }
#practice-time-picker { margin-block: 1rem; }
#practice-time-picker label { display: block; font-weight: 650; margin-block-end: .35rem; }
#practice-time-picker select { appearance: auto; background: var(--md-default-bg-color); color: var(--md-default-fg-color); border: 1px solid currentColor; border-radius: .45rem; min-height: 44px; padding: .35em .75em; width: min(100%, 24rem); }
#practice-time-picker select:focus-visible { outline: 2px solid currentColor; outline-offset: 3px; }
</style>

<div id="practice-time-picker" hidden>
  <label for="practice-time">How much time do you have?</label>
  <select id="practice-time" aria-controls="practice-sessions">
    <option value="two-minutes">2 minutes</option>
    <option value="five-minutes">5 minutes</option>
    <option value="fifteen-minutes">15 minutes</option>
  </select>
  <p id="practice-time-status" class="abp-sr" role="status" aria-atomic="true"></p>
</div>

<nav id="practice-time-links" aria-label="Practice by time">
  <ul>
    <li><a href="#two-minutes">Begin with 2 minutes</a></li>
    <li><a href="#five-minutes">Begin with 5 minutes</a></li>
    <li><a href="#fifteen-minutes">Begin with 15 minutes</a></li>
  </ul>
</nav>

<div id="practice-sessions">
  <section data-practice-duration="two-minutes" aria-labelledby="two-minutes">
    <h2 id="two-minutes">2 minutes: Pause at Darshan</h2>
    <p>Take a quiet moment with Shri Ganesha. If you wish, light the lamps or offer flowers. You can also simply stay with the image.</p>
    <p><a href="../../#darshan" target="_self">Darshan</a></p>
  </section>
  <section data-practice-duration="five-minutes" aria-labelledby="five-minutes">
    <h2 id="five-minutes">5 minutes: Read one verse</h2>
    <p>Go to Darshan first if you like, then open Bhagavad Gita 2.47. Read at your own pace and note a thought you would like to return to.</p>
    <p><a href="../../#darshan" target="_self">Darshan</a> · <a href="../../reader/bhagavad-gita/chapter-2/#gita-2-47" target="_self">Read Bhagavad Gita 2.47</a></p>
  </section>
  <section data-practice-duration="fifteen-minutes" aria-labelledby="fifteen-minutes">
    <h2 id="fifteen-minutes">15 minutes: Read or recite</h2>
    <p>Open the complete Hanuman Chalisa in its original Awadhi. Read silently or recite at your own pace. Nothing starts playing automatically.</p>
    <p><a href="../../reader/hanuman-chalisa/chapter-1/" target="_self">Read the complete Hanuman Chalisa</a></p>
  </section>
</div>
