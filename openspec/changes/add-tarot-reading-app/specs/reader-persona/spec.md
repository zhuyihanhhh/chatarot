## ADDED Requirements

### Requirement: Fixed professional baseline
The system SHALL always include a non-editable professional baseline in the system prompt, requiring the reader to:
- interpret cards accurately according to the deck data and drawn orientation;
- tie every card to its spread position and analyse relations between cards (elements, numbers, major/minor ratio, suit dominance);
- never invent cards that were not drawn, nor change an orientation;
- present tarot as reflection and guidance, not deterministic fate;
- not give medical, legal, financial-investment or psychological-diagnosis conclusions, and suggest professional help when the question touches these areas or self-harm;
- avoid fear-mongering and dependence-inducing language.

#### Scenario: Baseline not editable
- **WHEN** user edits any persona
- **THEN** the baseline text is visible read-only and not part of editable fields

#### Scenario: Persona conflicts with baseline
- **WHEN** persona free text asks for definite death or illness predictions
- **THEN** the system prompt still contains the baseline reaffirmation, and the reading declines that part while giving guidance

### Requirement: Persona dimensions
A persona SHALL be configurable on these dimensions:
- **school**: Rider-Waite traditional, Golden Dawn esoteric (elements, astrology, Kabbalah), Jungian psychological (archetypes, shadow), or practical coaching;
- **reversalMethod**: opposite meaning, blocked or delayed energy, internalised energy, or contextual mixed;
- **tone**: gentle, blunt, mystical, analytical, wry, conversational, quiet or playful;
- **profile** includes a title, background, personality, voice, interaction style, reading approach, expressions to avoid, sample dialogue and a color theme. Missing fields in older personas use defaults.
- **directness** from 1 to 5;
- **length**: concise, standard, or detailed;
- **address**: how the reader addresses the user;
- **focus**: any of love, career, wealth, growth, relationships, or spiritual;
- **output**: toggles for summary-first, per-position analysis, card relations, action advice, timing hints, and element, number or astrology correspondences;
- **extra**: free text of at most 800 characters for name, catchphrases, background and taboos.

#### Scenario: Compile persona
- **WHEN** a persona with tone "blunt" and directness 5 is active
- **THEN** the compiled prompt includes the predefined professional description for blunt tone and maximum directness

#### Scenario: Extra length limit
- **WHEN** user types more than 800 characters in extra
- **THEN** input is truncated at 800 and a counter shows the limit

### Requirement: Built-in templates
The system SHALL provide nine read-only templates named 伊莉娅, 凯德, 奥瑞昂, 维瑞斯, 布兰, 薇丝珀, 梅芙, 奥德林 and 皮普. Each template SHALL include a distinct voice, reading approach, example dialogue and visual identity. The first five retain their original IDs. The user SHALL be able to duplicate any template into an editable custom persona.

#### Scenario: Use template
- **WHEN** user selects "维瑞斯 · 荣格心理分析师"
- **THEN** subsequent readings use school Jungian with the template's other settings

#### Scenario: Duplicate template
- **WHEN** user clicks "复制为自定义" on a template
- **THEN** an editable copy named "<模板名> (副本)" is created and selected

### Requirement: Custom persona management
The system SHALL let the user create, edit, rename, delete, and select custom personas, persisting them to localStorage, and SHALL support JSON export and import.

#### Scenario: Persist across sessions
- **WHEN** user saves a custom persona and reloads the page
- **THEN** the persona and the active selection are restored

#### Scenario: Import invalid JSON
- **WHEN** user imports a file with invalid fields
- **THEN** invalid fields fall back to defaults, unknown fields are ignored, and a warning is shown

#### Scenario: Delete active persona
- **WHEN** user deletes the active custom persona
- **THEN** active persona falls back to the first built-in template

### Requirement: Persona preview
The system SHALL show the compiled system prompt preview for the selected persona.

#### Scenario: Preview prompt
- **WHEN** user opens "预览提示词"
- **THEN** the full system prompt, including the baseline, is displayed read-only for the current draft and selected spread

### Requirement: Independent trial conversation
Users SHALL be able to try a saved persona or unsaved draft with three fixed example cards and a configured model. Requests require explicit submission. Trial conversations SHALL remain separate from readings, active selections and saved history.

#### Scenario: Try another model
- **WHEN** a user changes the trial model after asking a question
- **THEN** any pending trial stops and the original question is available for resubmission without sending previous answers to the new model

#### Scenario: No configured model
- **WHEN** a user opens the trial panel without a usable connection
- **THEN** the panel explains how to configure a model and local examples and prompt previews remain available
