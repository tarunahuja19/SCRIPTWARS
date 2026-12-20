# Phase 2 — Research Findings (`RES-01`..`RES-12`)

- **RES-01 — Awwwards Interactive Canvas, Synth & Blueprint References (Anti-AI-Slop):**
  - MOD Synth (André Venâncio, HM Apr 2016): `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQF-Ewoe7Dq6DP2UnSBh2KRhJ9Rv6w3wDawvZmRScR_p_4dgod3xS38gBwoZFUXhbCE9PRlMavgrOWZ6zA5XZVh-n1uJ5VxyoIy9iAlGQaEozHl5SBmMHqmxRchoGv6`
  - Makers Bolt (PineDev Studio, HM Jan 2023): `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFhMMROvt63X3PKzAWzYm7hg603lGLYDIryZ7dcSU4WHxVrqcOOWtArc-bIEZGda8Y8hlfATrkZEUDKx5og2ZK474T98XTLdcJUvb_i7MaqlfsBhg1Vvs35NlXC4a7u2iM=`
  - SUBTRACT ONE (Julius Sohn, HM Jun 2020): `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQF8kiIkvqKGZXWysga-vBtkrZJW-DbSYZBKxQPQXKgRFLoR4ggNXYekFitfLGAA3hcB1cG8OxTap9nx9zuwHkXQQgE2_ELit6OPlNsPLu7SnyJowGgt8WaqrCxo9VLvl3L`
  - Melius (HM): `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFqBzpIcdxPQtmMXyngXPgPVFJ65mrO1P0-GLmdQ8mune6xlOonA6daNdyafNHNlftRjHeS4ce881xsmqaJOCQdkeUh4V0guMYb1QI2FcGX5AB8IYq5XUniUMI6`
  - Telepathic Instruments — Orchid (Love + Money Agency, SOTD Mar 28, 2025): `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQH4-Uxo_Aq_a6XId21mFPexDMeKI4fnRhLiy8S2rimE4wUg5R9O4k0s1zCtWNZJWeQ5H2Rs93VNxIzZpLuElTaaA6XbjjsJrRmxTIabSOUnSniSvzhaVi8s4jmWL79bWj0`
  - TELEMETRY (HM): `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQF0MCpORFHm_twaq4uhuUrq1Cz07Zl6eEwC39ZWsusbgihkG0CcKyGdrJ2qVUV-fCdAH0LDQ0WFpks-kHrD5EWMz6s4fiz58xTpG1lW_JhLq2wdfN6JeC9XR6Mxluc=`
  - *Actionable takeaway:* Tactile matte anodized instrument layout, exposed precision grid, tabular monospace readouts, hardware toggle/LED bezels, sharp `2px` radii, restrained amber/cyan accents.

- **RES-02 — `ui-ux-pro-max` Local DB** (`C:\Users\TARUN\.gemini\config\skills\ui-ux-pro-max-skill\src\ui-ux-pro-max\data\{styles,typography,ui-reasoning}.csv`):
  - Matte OLED-dark/Flat (`#0E1012`/`#14171B`/`#1B1F25`), `2px` radii, `1px` borders, tabular mono, ref-designators (`U1`, `SW1`, `LED1`), zero purple/glass/emoji clichés, system offline font stacks.

- **RES-03 — Pure `<svg>` vs Canvas:**
  - Pure retained-mode `<svg>` wins for ≤1,000 nodes (native hit-testing, CSS styling, DPR crispness, native `aria-*`/`tabindex`).
  - Sources:
    - FusionCharts: `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQE9ZztmsIC9KG1uRE5CodhQDA1bRT1Ytlp9W91cwV-IuwD9rbI-JmJ5LsbpUzzDi9qUY9c5Bu_OPD3G7zv0WJOFzqe1tk29AykhyFs2AnuDQe1o4bR4V0DjBu4Omh7YdSRJNhmx-V9uQkggCg=`
    - Konva comparison only — banned by RULE-01: `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGrTCVi-yOXOjvEPWHgRFA8NUH_uCk-ijfIKirl9TvWnj9HUhynsHyKEkSfblrbdf3DRgeXwM2C5Apk3R7jGuNjhN1jwPrnr2SK8wzDNae0DM9hS8jyeXKKrdCsQHge2D2fkmhY4glm`
    - Skillveris: `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQE20NFvCPtqFZ7InyffpEc83COcYTngKfPuuGao0xB2XMoa3xrRRXXS1_ZmE8pN0nIWijArabwBAB29YNkPdUJztU3GcNTXw_8qwyhEtwSXhmdGZmYY0mo_dsLonaCHE9Xrqw5WrJMkv6bavBHNBKzgQjwo9Ox2lu4a3XdIL43gWuw`

- **RES-04 — Pointer Events + `getScreenCTM().inverse()` + `DOMPoint`:**
  - Sources:
    - MDN `getScreenCTM`: `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFrhdFbSkCwlK-xuG64OU9zHJFAme4UPQjHABg9FpThMOsl4IPso-jgT-UaYqCuU3RikpMjAdAFmb1QaucjY-op1Cb226pm8T32S5FpfBlYvujLKPHbO8DblhEtR8Pl5QMWRX73fDC9Sk4Uw_vVW9slGArhP_rO3Ynct6EGgLUHZJIC6zWGHg==`
    - MDN SVG coords: `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQEZ8rKZLiC7sFjb4V0-mQum-nrPvI9JbGwo5Zp-pkZnpPhrbEylzaeqptPr-YeVlACpdnPocK3B5yP9l5Wgng7hzIRp6kFMxm4fWtMGgoqzDOFVL2Ce688bOauxnzpvdKl37P3NMSosYUFYPQMFSyInklbEsYiR-Q==`
    - Web Coding Center: `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGJ4GXjWJoMf15TlKKcpM-Tx3GOjMLA81oar6RdARMDXhdfPyCDZ6WheNdGPFH5tmBThyrCp_L2wi8ScPsQt--F7QCrYp1HPGII8pueKy72l7vmZ1QVEHD0VleU2e5kc_wFol5AebxB4gL3BSV29H9MCcNqzXIdIHEUsMbXdfG57e9sYxixI3fPLdTpkBwAhz3RdEf`
  - *Actionable takeaway:* Use `touch-action: none`, `setPointerCapture`/`pointercancel`, null-check `getScreenCTM()`.

- **RES-05 — ANSI/IEEE Std 91/91a gate symbols:**
  - Sources:
    - Spinning Numbers: `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFXZYnXnXiFjKS1hmheJjV1oOPrjXSWeDANvrr8EzGk4AUawQAzVupnCqCWIfI-KL6Rd1VUP7TJG0-b82gVFRu2NbijRAS58GPwEEdMbikEQtqC_seqjN5diutakxmOzpsz1JRe`
    - JLCHub: `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQETYOlrnKPpx8cpBeW0G0k69rp7wtroXP6cvgcPdlA4_7hmKQil2wuR0-TyliNkUcTLm0iQJ2C6De9H2-x-uJmNrTEixB6J-gh-twDOosk0fql9RnQh_YUOkc6NPVJaXWOdNaHrohDkr8CDCSb3XaayzmRPW`
    - JLCPCB: `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFWVMI5j5gm3XEhBhe7HBQ8cxfRzKFWOlmW9s0R-H2mJkjnN7CpZSYVLEqf1jjYTgdff52hiKck2WG2efHW6onT46RGZoG6PidI4oY1nqeza6hznsIyYy5fjKBSoEbU4qOC9M5xDis=`
    - Digisim XOR: `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQERE6rHMRQ1gcK2XJWFOvFW3BTgzL6xDBg0a1bth-_XTnu-XqKpf7weG_YYAWhszR-ZhefqFqGK4dgnT1GCLAUBxy5-d7n_hB9Ooi3DXRjKieeQB1mU9oq1mSY1ywuVCDbmFq3GpEkOXCwpX9jpgX3wlvjBpHr6uW2M8FDOj1xMpnI3HEZe`

- **RES-06 — NOR SR-Latch Physics & Double-Buffering:**
  - Sources:
    - All About Circuits: `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGnrxA1NoCAYfNc8-ilcJNVkfPSYE5V1gHN4zOrVjG6oYcJVHyU9SeYWKn-tiozy3VmpRlwgFGf6pwSwqLOtKzTVGHr8Jwe7J6p5CdmjPzLKJqpwjFxZ1-_UJQL0E5mnaoY7eiMUucfLifytbnpsZ9NDwGdux6Buis3lg==`
    - Virtual Labs: `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQE1L_5XYpuIRfE993zJrwD8W7P34gMeqA6hsbRu_eRE2ZKGRE83S3sNwylfVbg7jHPLXfMgXy2ax5ZFMH19-UiFCRmZXUSCNeC3esZASSfJ1UUIKAxQu6y5ws4YnlVYiFZefabplwg7Z6adIz_mw97zC5yyFpDGbHrbbg==`
    - EE StackExchange: `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQF3eKDSsCC4dgU2usxfD9ajOr3tFc2sgXsRcKfm0KA52rPDdsHbfi2v1Tg0CNKvcp2iLve6h-Y5Ph9Tl_Anxy9sx7rL9zeeLdhWTWIGk9hZmEsFWYZl54x-jllxvlV2xTY5Z3lRrqvpcBj6PoKkFGd4z7m1R4Si3GV-zxj7fKpLtVFVoI5UWwyRtrFiJvM51hQymbNGsdyxv7G6phiIg==`

- **RES-07 — WCAG 1.4.1/1.4.11 & Okabe-Ito Palette (Node-verified contrast):**
  - Cyan HIGH `#2DD4FF` (`10.87:1` on `#0E1012`) vs Slate LOW `#5C6B7F` (`3.51:1` on `#0E1012`, `3.31:1` on `#14171B`, `3.10:1` vs `#2DD4FF`), Safety Amber `#FF6B1A` (`6.69:1` on `#0E1012`), `"0"`/`"1"` text labels in `#8B949E`/`#E6EDF3` (`5.38–16.13:1`) or `#0E1012` on cyan chips, interactive borders `#586578` (`3.04:1` on `#14171B`), redundant width/fill/rail cues.
  - Sources:
    - WCAG 1.4.1: `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFuVWkpvBaoZ-Kd-fNTtYc-7ECfHqBnD4nh2MbzqQwIZW-2MjVJSqcO8oYLBc1r9Sm0c55Lw6IxTT7gfslBmlAN9tMvBULAZjhiQ2hSflprC3PYF_z9L4HdrD4danbTL9Dv_QXHEUdQYdHygPWJL_VaDx-x`
    - WCAG 1.4.11: `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQESaTIdmh5mouxoUm7JfV2WI6wdvIiYwA2-A1IWc-Bw1ovWPpIDPmXbyEUaqF0-spS7Z3N17ofzi9u162SCZtuqJNYUN9z-m6JOaE7DYCiRi0EiTidmFNdg-W4rK7A2-A_vq14tr_abNmvxlBU4fuS4AtmB46Hfs=`
    - FigCanvas Okabe-Ito: `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHChCLiu69CB-NPX4BkADHmwDxdZ12BpM3ingBkl6XdtpafX4raH5n4kNmcknqssenWFkFxAC7f7Ldvql6hYVA-v2IDvSbbRhpYdEjhrwsIGC7lRm1UvNVFY58rs0vZ11vA1qSr2R31ubDibmxgKzMY0PXJGY=`
    - Accessibility.build: `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQH56buFoVI9uZHwkgGua7TvjvCmQBbjfAYaYulFv57XDxmH5L87gOA0rk9mnh5GKvWZqeCNx4z7y_ZBS3IN5KC4l9x-Jxj31GIAmbvwtzfIXm-7Mr8J2z9PCptT4ZaulKwHsst39WOzMMt7tdhMTOBAa_oRyw==`

- **RES-08 — SVG Thin-Wire Hit Overlay:**
  - `16px` transparent hit path (`pointer-events="stroke"`) + `2–3px` visual path (`pointer-events="none"`).
  - Sources:
    - MDN `pointer-events`: `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHaXP8SVRA6Veb3jkdCfUZVcpH3OKIf66-IsDDG_xRmogbcR7WVRHhu-SScO7BsEV6wgIcdPKDUfB2VZLFbqaDkzYQH5pebb109qE_4EkxABAyF0WFrlVq75KhD2tcnkIixTzUWhsb-eQdgf1XAzVvPMfpsvBy9tA_aYXNtFQIonzkh-1GJdvQnCw==`
    - Smashing Magazine: `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFGu-WtTlmO6G9RpKLibreKINCqFGnz0JCj-wJRRejP0Ph2A1_q0SVBKzNkbSZvsNhPNwPjYR9nJvdrGGnqKvdafLVls9kG4sokoJQtRaumSUv3IEd1YSuQgoFJoHmx_ehF-9UGgaJhRgv7-ogPrPxLHdTMLO2O76u5UGZquby9f0Lz5oLHwo=`

- **RES-09 — `localStorage` Quota & `Blob` JSON Export:**
  - Detect `e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED'` (+ legacy deprecated `code === 22 || code === 1014` fallback, `storage.length !== 0`, `SecurityError`).
  - Sources:
    - MDN `QuotaExceededError`: `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHWWkR1X_lkgDf9COlhEhRhnbewyPY7OMi9_niu7OwZOUvAEsIqLh5tpaIgC-nOC2Qnfr_IbYjSbVlwjp__1GRGu_Du0QhRyDoK-ghHWFzZYsBd5zG7Hsxj4xSFAwlPFH6nzAM5S5qAMoHEWo9EHKl_4lGJ6Qd8O9v2`
    - Web Storage: `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHEWevWoD1fqVQQX1tEQnzSaTVdom_kuGz8ft0FQ_OLqK3esUsYynql-SKFt60rWOBiX2qqSxeiGK31vEpnZQcQWsHUmQQnG0EtK3BbME-eVxO1qAnTNwl6XPe8IewCxUWt3GDT-pIlnd7HqzeLwPUw5hcW4xEgsYqRVcQ6XLTj9IdPF-K2djG6bTdH0T6dRoI=`
    - `Blob`: `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFphmF0jdnvdrrbW9XB4PDZJuUL8cUTXlLJh87GbeHx2c08VScAOlSTa9ggFX9x9dlyJ4d37yiK73LrBHpI581jcAu0LE1kGWvTjgKgbhCkEM0w8RdWQ4V-Kpvp_xXL4Cvxshi0tR520nJA6w==`
    - `createObjectURL`: `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQEEfhnr14XByk4WeL5IS8uj94HUKVW0xdbo_E986zrpAkOboyJMLNiwohyGqzSX1fnwzTqTd-PRQpcAWA3B5cz5PCT2w9XMEukdmOmQghNu0PhD-GPWijJ8_UTEt0_RY56FDBJ11cVNR0P7OWDUA0b9N9PxfHTM1y_FdEjA==`
    - `revokeObjectURL`: `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQH8YHKsk12liF0VGqVyHA0Yjn2AgXGwHFBumYiJWTBQypzni_73TVb8sI-4ljAcdfq1ySmeCcM4sQGVjXN6UB3up7NEUVRo4K01eEtWj3eLKV1MDNP8N5w99FlYaKdp5KGejKw0TryPPn7a6uJ-ZTdH_c_2-M5wiBbWWwFs6zY451I=`

- **RES-10 — `file://` Protocol Traps:**
  - No `crypto.randomUUID()`, no `<script type="module">` (use classic `<script defer>` dual-env UMD-lite scripts!).
  - Sources:
    - MDN `randomUUID`: `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGdeamt-PWHfSUrsDs0W2KgfH2h-SMQ8bVgRMR4jEX3O4ocKrr81Tm8Diqsvh2exizM1FvzMkTrK_Ia0lDuTSkvFa_nLGOkF-Hz30sJGBEYEv1Xe3X9WE6VI8b_mnmCeO-Qj4JdS6YuYNHAJ8Mu1OfCuoKYbYxg5g==`
    - `SecurityError`: `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGbk3ugBmErBvnhFPQdb_TKN-xChaM5PTwKUkwXv8g9wliQsHJx5xHFiI7IuXeC3J-GjrKe7B7GU7pHK8RmwLYG_duEW4sku36wdDd0LVhpI4tltAg8e9lQHRvTRoWoijV_EsqIgt9HSz_hDI3Sw3ZOF9khtRdLHqrExQ==`
    - Same-Origin `file:`: `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGEQWa9qVRbCVNyFZnrzeKPD2QJEmlBqwtw5i6MatcnNAXQaq_bZEepSwXXAh0Iw1KVSyq7z4dyTXGPhh5E-z4VEOOqs_QtHXuZEcQVG0p5HaXDqaxxKokzT5qtW_NP4d-tAFx8yOK5pbZUPnMQImLJPbxhAsi8QZYXY2LTBcABn17nUAiRw9E=`
    - ES modules CORS: `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHoZeiefORHvW_RFWUhjVWM6OIgtHiBeI09-5gYbDaonID1gZMH7wRfDcqmdrykNRuDKy7pFfRbMjlMhh7rIEsGOpVW_VgxJCYkNsEWuFDYVrhLWi6AZ-Pb8pB_mAWqc1ad0SeX0XyMabDY84nG0jaHODTyuLICk4mG-vbnqTzxSCv_Nb9tcUf5NYgc28W8Xob64IaBXgngFdiHWHxaYqBb4g==`

- **RES-11 — Open-Source Logic Simulator UX:**
  - Digisim: `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGWSKj9OsZCMcsetsuHcKzyOCIlvH6nrTVhQoy2RWh5c_K9JDpD4tayd9lg1ovXgKhsL5Erzj6uOYLHUhEhKd-2MxnzWylUa5Kbx1HqA3XrKHvpMYeYk0VLevL0s383T_Q0Yo4Yh7N8CHO558sk2kco`
  - Logisim-evolution: `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFeUZvsknq9_bm-c72e4i5spBkf6j4xZue8rmQWZAJIXyIkvt30B6XUeODUxRVhxuCfUHQuUcuX4V6XScwejPaubNw4SkOZN6-I7OtUqiO-_ZEQql3Q5kQKFtC0jlqs3A==`
  - CircuitVerse: `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHsV27-uSFPJn2gkOZaZiQM0nMc8EY9hzxiHsQW6-4q_tbTBX59-ipr_Q5x8OLQqzbhcWQ1K3xT2pvtCLh84hxrBwm4ritVEiBlE-e1ywmxwqyjKWt0W6DApJjKyAfL3O2zQEIv_TCjrmf0tQmzEf7ylXcTu8zgtppkq2M=`
  - Digital: `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGdJKWABO199PmNngq2BaabwLVNQLsDWMg5Vlr6-1l5fdZJCvfjkmnuUjM4Cn0X0h6h3DOUvpIDomAUX_Y2ybk-IQwRoWvqpQyM0wWebJaza6qVf9F4VDjCeycFAuGBEc38xBOc`

- **RES-12 — Accessibility & UX (`ui-ux-pro-max` local `quick-reference.md` & `ux-guidelines.csv`):**
  - ≥4.5:1 text contrast, visible focus rings, `aria-label` on icon-only buttons, `color-not-only`, `prefers-reduced-motion`, no emoji icons, fat hit targets, tabular numbers, `aria-live="polite"` toasts, `role="alert"` errors, `Esc` escape route, undo support.
