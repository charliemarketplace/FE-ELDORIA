# Camp talks

One file per pair of heroes. A pair grows closer by winning battles together and by talking at camp.
Each support rank (C, then B, then A) opens one talk. The player sees each talk once.

```yaml
id: lead_scout            # unique
party: custom             # custom: pair names are story roles (lead, scout, caster, healer) of heroes the player made
                          # haterades: pair names are premade hero ids (brannoc, gorza, pell, wren, brother, tamsin, ilsabet)
pair: [lead, scout]
C:                        # one line per entry, "speaker: text"; the speaker is one of the two pair names
  - lead: "Hello, {scout}."   # {lead} and {scout} become the heroes' first names
  - scout: "Hi."
B: [ ... ]
A: [ ... ]
```

Write for any hero in that role: a custom lead may be a fighter, barbarian or paladin. Talk about the
role, not the class. Short lines, plain words. `npx vitest run tests/camp.test.ts` checks every file.
