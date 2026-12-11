import type { CSSProperties } from 'react';
import { ArrowUpRight, Check, Plus } from 'lucide-react';
import type { RecipeConfig } from '@/recipe/config';
import { matchingPreset, presets, type PresetId } from '@/recipe/presets';

import { PresetSketch } from './preset-sketch';

export function PresetPicker({ config, onSelect }: { config: RecipeConfig; onSelect: (id: PresetId) => void }) {
  const selected = matchingPreset(config);
  return <section className="preset-section" aria-labelledby="preset-heading">
    <div className="recipe-intro"><span className="eyebrow">A BETTER STARTING POINT</span>
      <h1 id="preset-heading">Your next build, defined.</h1>
      <p>Start with a recipe. Tweak the details. Take a clear brief to your coding agent.</p>
    </div>
    <div className="preset-heading"><h2>Choose your starting point</h2><span>{selected ? 'Ready to customize' : 'Custom recipe'}</span></div>
    <div className="preset-grid">
      {presets.map((preset) => (
        <div key={preset.id} className="preset-card" data-selected={selected === preset.id}
          style={{ '--preset-color': preset.color } as CSSProperties}>
          <button type="button" className="preset-select" aria-pressed={selected === preset.id}
            aria-label={preset.label} aria-describedby={`preset-copy-${preset.id}`} onClick={() => onSelect(preset.id)}>
            <PresetSketch id={preset.id} />
            <span className="preset-title">
              <strong>{preset.label}</strong>
              {preset.id === 'web' && <span className="recommended">Recommended</span>}
              <span className="preset-check">{selected === preset.id ? <Check size={15} /> : <ArrowUpRight size={15} />}</span>
            </span>
            <span className="preset-copy" id={`preset-copy-${preset.id}`}>{preset.description}</span>
          </button>
          <details className="preset-notes">
            <summary aria-label={`${preset.label} architecture notes`}>Architecture notes <Plus size={13} /></summary>
            <p>{preset.notes}</p>
            <span className="preset-detail">{preset.detail}</span>
          </details>
        </div>
      ))}
    </div>
    <p className="preset-footnote">Presets keep your brief, notes, domain, sender, and repository URL.</p>
  </section>;
}
