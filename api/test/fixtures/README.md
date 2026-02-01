# Test Fixtures

Test corpus files for domain-specific flashcard generation testing.

## Available Fixtures

| File | Domain | Word Count | Status |
|------|--------|------------|--------|
| `japanese-vocabulary.txt` | LANG | ~800 | Complete |
| `general-knowledge.txt` | GENERAL | ~730 | Complete |
| `medical-content.txt` | MED | ~950 | Complete |

## File Format

Each fixture follows this header format:
```
# Source: [description of content sources]
# Domain: [domain id]
# Word count: ~[approximate]
# Purpose: Test corpus for [DOMAIN] domain card generation
```

## Content Structure

Each fixture includes:

1. **Domain-specific sections** matching prompt card types
2. **Edge cases section** for unsuitable content filtering tests

### Edge Case Types

All fixtures include content that should be filtered with these reasons:
- `systems_thinking` - Complex interconnected concepts
- `open_ended` - Discussion/analysis prompts
- `opinion` - Value judgments without evidence
- `insufficient_detail` - Incomplete information

## Usage

These fixtures are used for:

1. **Unit tests** - Validate prompt behavior against known inputs
2. **Integration tests** - End-to-end card generation testing
3. **Quality gates** - Verify 90%+ cards need no editing

## Adding New Fixtures

When adding a new domain fixture:

1. Follow the header format above
2. Include 15-20 testable items
3. Include 3-4 unsuitable content items
4. Match sections to the domain's prompt card types
5. Update this README checklist

## Fixture Checklist

- [x] LANG - `japanese-vocabulary.txt`
- [x] GENERAL - `general-knowledge.txt`
- [x] MED - `medical-content.txt`
- [ ] STEM - (future)
- [ ] CODE - (future)
