import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  clearEcosystemState,
  CURRENT_ECOSYSTEM_ID,
  ECOSYSTEM_PROJECTS,
  ECOSYSTEM_STORAGE_KEY,
  readEcosystemState,
  writeEcosystemState,
} from './ecosystem';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
  };
}

describe('ecosystem', () => {
  it('defines IlhamGPT as current active project with 10 projects in canonical order', () => {
    assert.equal(CURRENT_ECOSYSTEM_ID, 'ilhamgpt');
    assert.equal(ECOSYSTEM_PROJECTS.length, 10);

    const ids = ECOSYSTEM_PROJECTS.map((p) => p.id);
    assert.deepEqual(ids, [
      'ilhamgpt',
      'ilhamportofolio',
      'ilhamboost',
      'ilhamdirectory',
      'ilhamgames',
      'ilhamnasa',
      'ilhammovie',
      'ilhambooks',
      'ilhamresep',
      'ilhammuseum',
    ]);

    assert.equal(ECOSYSTEM_PROJECTS[0].name, 'IlhamGPT');
    assert.equal(ECOSYSTEM_PROJECTS[6].name, 'IlhamMovie');
    assert.equal(ECOSYSTEM_PROJECTS[9].name, 'IlhamMuseum');
  });

  it('uses valid https URLs and /assets/ecosystem/<id>.jpg paths for every project', () => {
    for (const project of ECOSYSTEM_PROJECTS) {
      assert.match(project.url, /^https:\/\//);
      assert.equal(project.logo, `/assets/ecosystem/${project.id}.jpg`);
    }
    assert.equal(
      ECOSYSTEM_PROJECTS.find((p) => p.id === 'ilhamdirectory')?.url,
      'https://ilhamdirectory.my.id'
    );
  });

  it('round-trips and clears session state under ilham_ecosystem_state_v1', () => {
    const storage = createMemoryStorage();
    assert.equal(ECOSYSTEM_STORAGE_KEY, 'ilham_ecosystem_state_v1');
    assert.deepEqual(readEcosystemState(storage), {
      open: false,
      scrollTop: 0,
      lastProjectId: null,
    });

    writeEcosystemState({ open: true, scrollTop: 245.7, lastProjectId: 'ilhammovie' }, storage);
    assert.deepEqual(readEcosystemState(storage), {
      open: true,
      scrollTop: 246,
      lastProjectId: 'ilhammovie',
    });

    clearEcosystemState(storage);
    assert.deepEqual(readEcosystemState(storage), {
      open: false,
      scrollTop: 0,
      lastProjectId: null,
    });
  });
});
