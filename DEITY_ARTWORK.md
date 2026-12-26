# Owner-approved deity artwork

On 15 October 2026 the owner approved the displayed previews with:
“allow every pic till surya”. This covers the first 16 generated images:
Ganesha, Shiva, Vishnu, Durga, Rama, Krishna, Lakshmi, Hanuman, Saraswati,
Murugan, Yoga Narasimha, Venkateswara, Vitthala, Shirdi Sai Baba, Kali and Surya.
On 16 October 2026 the owner approved all displayed current previews with
“yes use all this pics and update them accordingly everywhere”. This adds
Chandra v4, Brahma v4, Rahu v2, Shukra v2, Dattatreya, Radha, Parvati, Sita,
Annapurna, Dhanvantari, Hayagriva, Dakshinamurti, Shani, Mangala, Brihaspati,
Ketu, Budha, Lalita Tripurasundari and the Navagraha group (35 identities total).
Rejected earlier Brahma, Rahu and Shukra drafts are excluded. At that stage,
Kubera, Ayyappa, Varahi and Meenakshi had not yet been generated.
No remaining Category 1 identity is approved by implication.

## Next twenty: approved lifelike portraits

On 16 October 2026 the owner approved the twenty full-colour lifelike previews:
“all are ok and add the correct or revised pictures to the correct deities”.
This brings the explicit allowlist to **55 identities** (110 responsive assets).
The new portraits depict living divine presences, not the rejected statue-finish
attempts. Previously approved site assets are preserved, not replaced.

- Kubera, Ayyappa, Varahi, Meenakshi, Bhairava, Bala Tripurasundari, Gayatri,
  Bhuvaneshwari, Kamala, Kamakshi, Raja Shyamala/Matangi, Ardhanarishvara,
  Pratyangira, Bagalamukhi, Mookambika, Tulasi, Renuka/Yellamma, Veerabhadra,
  Nataraja and Parashurama.
- `LIFELIKE_PREVIEWS` records the exact selected source names under the local
  `next-20-lifelike/` preview folder. Bhairava uses `bhairava-lifelike-corrected.png`
  (rope noose), not the earlier bead-loop draft. Kamakshi's selected file contains
  the five-flower-arrow correction; Nataraja's contains the final regenerated
  classical dance pose, not either superseded rightward-raised-foot draft.
- Renuka/Yellamma is a gentle two-armed maternal interpretation, not a replica
  of a particular regional temple idol. Gayatri uses five visible faces in a fan.
  Ardhanarishvara deliberately combines Shiva on the figure's right (viewer
  left) with Parvati on its left; it must not be assigned to an unrelated deity.
- Exact catalogue keys avoid conflating Varahi with Varaha, Pratyangira with
  Narasimha, Bala with Lalita, Matangi with Saraswati, or Kamala with a generic
  reused Lakshmi picture. No new catalogue entries or aliases are introduced.

Selected revised PNG SHA-256 (verified against the actual generated originals):

| Source | SHA-256 |
| --- | --- |
| `bhairava-lifelike-corrected.png` | `2a0e79d444de4c6e805afaca62a4add45be70097da603c3147398897d80498bc` |
| `kamakshi-lifelike-preview.png` | `58dcfa6e8597f9826612ad6404433dda39dc4281b0f88f4e2f3a18a73de87616` |
| `nataraja-lifelike-preview.png` | `2892fcbb5389cda2891d214618f6798d0aabd449d670d33f37e8d694d34d7ee4` |

`hooks/deity_art.py` is the explicit allowlist shared by the homepage,
Category 1 and existing section-introduction rendering. There is no substring,
alias, gender or avatar inference, and no reuse on unrelated categories.
The homepage's two top-banner guardian portraits also use this allowlist:
Ganesha and Shiva must never fall back to the older royal-home image files.
Navagraha uses the approved nine-deity tableau, never an individual god.
Brahma's four visible heads use an illustrative fan arrangement, not a claim
to cardinal-direction temple iconography. Navagraha's three-by-three grouping
is illustrative, not a prescribed ritual directional layout.

The artwork was generated with the built-in image tool and individually shown
to the owner before approval. It is modern artistic interpretation, not a
photograph or certified reproduction of any temple idol. Kali's approved
preview uses a non-graphic golden symbolic head attribute. Murugan is the
single-faced Vel-bearing form; Narasimha is the peaceful Yoga form;
Venkateswara is the Tirumala murti, not Hanuman despite shared use of “Balaji”.

Previews and prompt/reference notes remain in the local sibling
`outputs/deity-previews/` folder; unapproved previews must not be copied into docs.
`scripts/prepare_deity_art.py` packages only approved PNGs as 640px and 1254px
quality-92 WebP. Selected preview versions are explicit in `PREVIEW_VERSIONS`.
Already packaged assets are preserved. It does not crop, repaint or alter identifying attributes.
Pillow is needed only for this developer packaging command, not the site build;
the bundled desktop Python includes it. No site dependency was added.

The responsive sources use explicit dimensions, lazy loading and asynchronous
decoding. Whole-image containment avoids clipping crowns, arms or attributes.
Large original PNGs are not shipped to website visitors. Existing collection
data, canonical IDs, URLs and all astronomy remain unchanged.

Checks: strict MkDocs build, `python scripts/test_deity_art.py`, site smoke audit,
homepage hook test and responsive homepage/browser checks.

## 21 December 2026: nine individually approved portraits

Only the reviewed versions of Andal, Bhudevi, Ekadanta Ganapati, Mahaganapati,
Padmanabha, Lakshmi Hayagriva, Lakshmi Narasimha, Varadaraja Perumal and
Venkateshwara are included in this release. Each new source is an original,
owner-approved AI-generated illustration and is published only as responsive
WebP copies, not the private review PNG or archive. Mapping is by exact
Category 1 identity. No work IDs, catalogued recordings or Darshan artwork
were changed.

Venkateshwara's new lifelike interpretation with a raised blessing palm
is available alongside both existing approved gallery images. The dedicated
Venkateshwara / Balaji / Srinivasa profile features the lifelike one.
It is not a reproduction of the Tirumala idol or a claim about its mudra.
Existing Original and New options, links and filenames are retained.

## 21 December 2026: seventeen additional approved portraits

The 17 numbered review-sheet portraits are approved for Category 1 profiles and the gallery. Katyayani is assigned only to the Navadurga entry shown in that review; the standalone entry is unchanged. The new profiles use responsive WebP copies of the exact approved portraits. Existing gallery editions, Darshan, catalogue identities, scripture provenance and recording links are unchanged.

## 26 December 2026: 25 new, individually accepted portraits

The owner explicitly approved all 25 reviewed original portraits after the final visual review on 26 December 2026. The collection now maps 174 of 348 Category 1 identities and divine forms, compared with 149 before this addition. The exact selected original hashes, individual iconographic source links, interpretive limitations, and hashes of the 75 uncropped square WebP assets are recorded in [the 26 December edition manifest](data/deity-artwork-approved-2026-12-26.json). These are modern AI-generated artistic interpretations, not photographs or certified reproductions of temple idols. The historical and regional sources are context for the artwork, not proof of a universal ritual pose. No old artwork, existing gallery variants, Darshan, Ganesha artwork, canonical work IDs, scripture or astronomical data was changed. The original PNGs and rejected drafts remain out of the website repository. The 256px grid assets stay lazy-loaded; the 640px and 1254px images are accessed only from individual detail pages.

## 26 December 2026: second batch of 24 individually approved portraits

The owner accepted the 24 reviewed portraits, including requested photorealistic refinements and hand-gesture corrections. Coverage becomes 198 of 348 Category 1 identities; 150 remain. The [second edition manifest](data/deity-artwork-approved-2026-12-26-batch2.json) records exact selected PNG hashes, each source reference and artistic limitation, and the 72 responsive asset hashes. All drawings are modern AI-generated artistic interpretations, not photographs or certified replicas. Where an owner-selected upright blessing differs from a textual boon gesture, the manifest explicitly records that variation; it is not claimed as prescribed iconography. No old portraits, Darshan, Ganesha artwork, catalogue IDs, recordings, scripts or astronomy changed. Only uncropped responsive WebP renditions are shipped.

## 26 December 2026: third batch of 25 individually approved artworks

The owner approved all 25 reviewed artworks, including sacred aniconic and narrative interpretations with explicitly documented source limitations. Coverage becomes 223 of 348 Category 1 identities; 125 remain. The [third edition manifest](data/deity-artwork-approved-2026-12-26-batch3.json) records exact selected original hashes, source references, artistic notes and 75 responsive asset hashes. These modern AI-generated works are artistic interpretations, not shrine photographs or certified replicas. Existing gallery editions, Ganesha, Darshan, works, scripture and astronomical data are unchanged.

## 26 December 2026: owner-approved visual quality refinements (9 existing identities)

The [refinement overlay](data/deity-artwork-refinements-2026-12-26.json) records the prior exact approval records and replacement image hashes. The owner approved the identified framing and iconography corrections after reviewing the individual revised PNGs. This changes only the named existing gallery image bytes, not identity, catalogue coverage, existing scripture/recordings/Darshan or navigation. Superseded approval metadata remains unchanged.

## 26 December 2026: fourth batch of 25 individually approved artworks

Owner reviewed and approved all 25 exact images, including living river/mountain personifications and requested artistic hand-gesture refinements. Coverage becomes 248 of 348, 100 remain. The [edition manifest](data/deity-artwork-approved-2026-12-26-batch4.json) records exact original and responsive hashes, source references and artistic limitations. These are contemporary AI-generated devotional interpretations, not documentary shrine photographs. No previous artwork or canonical identity changed by this addition; the separately recorded nine owner-approved refinements remain intact.

## 26 December 2026: fifth batch of 25 individually approved artworks

Owner reviewed and approved all 25 exact images, including living river/mountain personifications and requested artistic hand-gesture refinements. Coverage becomes 273 of 348, 75 remain. The [edition manifest](data/deity-artwork-approved-2026-12-26-batch5.json) records exact original and responsive hashes, source references and artistic limitations. These are contemporary AI-generated devotional interpretations, not documentary shrine photographs. No previous artwork or canonical identity changed by this addition; the separately recorded nine owner-approved refinements remain intact.

## Sixth approved artwork edition — 26 December 2026

The owner reviewed and approved all 25 exact originals. Coverage becomes 298 of 348, with 50 remaining. The [sixth edition manifest](data/deity-artwork-approved-2026-12-26-batch6.json) records exact original and responsive hashes, source references and interpretive limitations. Contemporary AI-generated devotional artwork is not a documentary shrine photograph. Existing gallery editions, Darshan, canonical IDs, scripture and computation remain unchanged.

## Seventh approved artwork edition — 26 December 2026

The owner approved all 25 exact final originals after correction and duplicate replacement. Coverage becomes 323 of 348, with 25 catalogue entries remaining. The [seventh edition manifest](data/deity-artwork-approved-2026-12-26-batch7.json) records exact original and responsive hashes, source references and interpretive limitations. Contemporary AI-generated devotional artwork is not a documentary shrine photograph. Existing gallery editions, Darshan, canonical IDs, scripture and computation remain unchanged.

## Final approved artwork edition — 26 December 2026

The owner approved every final artwork on 26 December. Coverage reaches 348 of 348 Category 1 catalogue entries. The [eighth edition manifest](data/deity-artwork-approved-2026-12-26-batch8.json) records 24 new original illustrations and one explicit reuse of the previously approved Tamraparni Tamil Nadu artwork, with original and responsive-file hashes. The eight batches provide 199 new route placements from 198 new original illustrations and one reused assignment. Collective and poorly documented regional representations are interpretive, not certified ritual iconography. Existing gallery editions, Darshan, canonical IDs, scripture and computation remain unchanged.
