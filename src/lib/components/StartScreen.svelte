<script lang="ts">
  import { game } from '../stores/game.svelte';
  import { getHighScores, clearHighScores, updateHighScoreName } from '../utils/helpers';

  let nameValue = $state('');
  let highScores = $state(getHighScores());

  // Refresh scores and sync name whenever we return to the start screen
  $effect(() => {
    if (game.screen === 'start') {
      highScores = getHighScores();
      nameValue = game.playerName;
    }
  });

  let recentPlayers = $derived([...new Set(highScores.map((h) => h.n))].slice(0, 5));

  function refreshScores() {
    highScores = getHighScores();
  }

  function handleNameInput(e: Event) {
    nameValue = (e.target as HTMLInputElement).value;
    game.setPlayerName(nameValue);
  }

  function handleClear() {
    if (!confirm("Clear all high scores? This can't be undone.")) return;
    clearHighScores();
    refreshScores();
  }

  function handleStart() {
    if (nameValue.trim().length > 0) game.startGame();
  }

  let nameInputEl = $state<HTMLInputElement | null>(null);
  // Focus the name box each time this screen opens (hardware keyboards can type straight away).
  $effect(() => {
    if (game.screen === 'start' && nameInputEl) nameInputEl.focus();
  });

  function handleKeydown(e: KeyboardEvent) {
    if (e.key === 'Enter' && !e.repeat && nameValue.trim().length > 0) game.startGame();
  }

  let editingIndex = $state<number | null>(null);
  let editName = $state('');

  function formatDate(ts: number): string {
    const d = new Date(ts);
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  }

  function startEdit(i: number) {
    editingIndex = i;
    editName = highScores[i].n;
  }

  function saveEdit(i: number) {
    const trimmed = editName.trim().toUpperCase();
    if (trimmed.length > 0) {
      updateHighScoreName(i, trimmed);
      refreshScores();
    }
    editingIndex = null;
  }

  function handleEditKeydown(e: KeyboardEvent, i: number) {
    if (e.key === 'Enter') saveEdit(i);
    if (e.key === 'Escape') editingIndex = null;
    e.stopPropagation();
  }

  let canStart = $derived(nameValue.trim().length > 0);
</script>

<div class="overlay" class:visible={game.screen === 'start'} inert={!(game.screen === 'start')}>
  <div class="card">
    <button class="back-btn" onclick={() => game.goToLanding()}>← Back</button>
    <div class="emoji-hero">🌠</div>
    <h1 class="title">SKY TYPER</h1>
    <p class="subtitle">
      Type the falling words before they escape!<br />5 levels of cosmic typing adventure.
    </p>

    <div class="form">
      <div class="field">
        <div class="label">Your name</div>
        <div class="input-wrap">
          <input
            class="input-field"
            type="text"
            placeholder="Enter your name..."
            maxlength="12"
            value={nameValue}
            oninput={handleNameInput}
            onkeydown={handleKeydown}
            bind:this={nameInputEl}
          />
          {#if nameValue.length > 0}
            <button
              class="clear-name-btn"
              onclick={() => {
                nameValue = '';
                game.setPlayerName('');
              }}
              tabindex="-1"
            >
              x
            </button>
          {/if}
        </div>
      </div>

      {#if recentPlayers.length > 0}
        <div class="quick-pick">
          <div class="label center" style="margin-bottom: 4px; font-size: 14px;">
            Previous Players
          </div>
          <div class="quick-names">
            {#each recentPlayers as name (name)}
              <button
                class="name-chip"
                class:active={nameValue.toUpperCase() === name}
                onclick={() => {
                  nameValue = name;
                  game.setPlayerName(name);
                }}
              >
                {name}
              </button>
            {/each}
          </div>
        </div>
      {/if}

      <div class="field">
        <div class="label">Difficulty</div>
        <div class="toggle-row">
          <button
            class="toggle-btn"
            class:selected={game.difficulty === 'easy'}
            onclick={() => game.setDifficulty('easy')}>🌱 Easy</button
          >
          <button
            class="toggle-btn"
            class:selected={game.difficulty === 'normal'}
            onclick={() => game.setDifficulty('normal')}>⚡ Normal</button
          >
          <button
            class="toggle-btn"
            class:selected={game.difficulty === 'hard'}
            onclick={() => game.setDifficulty('hard')}>🔥 Hard</button
          >
        </div>
      </div>

      <div class="field">
        <div class="label">Time per level</div>
        <div class="time-row">
          <button class="time-btn" onclick={() => game.setTimePerLevel(game.timePerLevel - 5)}
            >−</button
          >
          <div class="time-display">{game.timePerLevel}s</div>
          <button class="time-btn" onclick={() => game.setTimePerLevel(game.timePerLevel + 5)}
            >+</button
          >
        </div>
      </div>
    </div>

    <div class="start-actions">
      <button class="btn btn-primary" disabled={!canStart} onclick={handleStart}>🎮 Start</button>
    </div>
    <div class="hint" class:ready={canStart}>
      {canStart ? 'Press ENTER to start' : 'Enter your name to begin'}
    </div>

    <div class="divider"></div>

    <div class="scores-section">
      <div class="label center">🏆 High scores</div>
      {#if highScores.length === 0}
        <div class="no-scores">No scores yet - be the first!</div>
      {:else}
        <div class="score-list">
          {#each highScores.slice(0, 5) as hs, i (hs.d)}
            <div class="score-row" class:odd={i % 2 === 1}>
              <div class="rank">{i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1}</div>
              <div class="score-info">
                {#if editingIndex === i}
                  <input
                    class="edit-name-input"
                    type="text"
                    maxlength="12"
                    value={editName}
                    oninput={(e) => (editName = (e.target as HTMLInputElement).value)}
                    onkeydown={(e) => handleEditKeydown(e, i)}
                    onblur={() => saveEdit(i)}
                    autofocus
                  />
                {:else}
                  <div class="score-name-row">
                    <span class="score-name">{hs.n}</span>
                    <button class="edit-btn" onclick={() => startEdit(i)} tabindex="-1">edit</button
                    >
                  </div>
                {/if}
                {#if hs.t}<div class="score-meta">{hs.t}</div>{/if}
                <div class="score-date">{formatDate(hs.d)}</div>
              </div>
              <div class="score-val">{hs.s.toLocaleString()}</div>
            </div>
          {/each}
        </div>
      {/if}
      <div class="secondary-actions">
        <button class="btn btn-ghost btn-sm" onclick={() => game.openCustomWords()}
          >📝 Custom words</button
        >
        <button class="btn btn-ghost btn-sm" onclick={handleClear}>🗑️ Clear scores</button>
      </div>
    </div>
  </div>
</div>

<style>
  .overlay {
    position: fixed;
    inset: 0;
    z-index: 200;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(10, 0, 30, 0.92);
    backdrop-filter: blur(20px);
    opacity: 0;
    transition: opacity 0.5s;
    pointer-events: none;
  }
  .overlay.visible {
    opacity: 1;
    pointer-events: all;
  }

  .card {
    position: relative;
    text-align: center;
    max-width: 480px;
    width: 92%;
    padding: 32px 28px;
    background: linear-gradient(135deg, rgba(45, 27, 105, 0.8), rgba(74, 44, 138, 0.6));
    border: 1px solid var(--glass-border);
    border-radius: 28px;
    box-shadow: 0 20px 80px rgba(0, 0, 0, 0.5);
    transform: scale(0.9) translateY(20px);
    transition: transform 0.5s cubic-bezier(0.34, 1.56, 0.64, 1);
    max-height: 92vh;
    overflow-y: auto;
  }
  .card::-webkit-scrollbar {
    width: 6px;
  }
  .card::-webkit-scrollbar-thumb {
    background: rgba(255, 255, 255, 0.2);
    border-radius: 3px;
  }
  .overlay.visible .card {
    transform: scale(1) translateY(0);
  }

  .back-btn {
    position: absolute;
    top: 16px;
    left: 16px;
    font-family: 'Fredoka', sans-serif;
    font-size: 14px;
    font-weight: 600;
    padding: 6px 14px;
    border-radius: 10px;
    border: 1px solid var(--glass-border);
    background: rgba(255, 255, 255, 0.06);
    color: rgba(255, 255, 255, 0.72);
    cursor: pointer;
    transition: all 0.2s;
  }
  .back-btn:hover {
    background: rgba(255, 255, 255, 0.1);
    color: var(--txt);
  }

  .emoji-hero {
    font-size: 48px;
    margin-bottom: 8px;
  }
  .title {
    font-family: 'Lilita One', sans-serif;
    font-size: 34px;
    margin-bottom: 6px;
    background: linear-gradient(135deg, var(--gold), var(--pink), var(--cyan));
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    background-clip: text;
  }
  .subtitle {
    font-family: 'Fredoka', sans-serif;
    font-size: 14px;
    opacity: 0.7;
    margin-bottom: 20px;
    line-height: 1.5;
  }

  .form {
    text-align: left;
    margin: 0 auto;
    max-width: 380px;
  }
  .field {
    margin-bottom: 16px;
  }
  .label {
    display: block;
    font-family: 'Fredoka', sans-serif;
    font-size: 14px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 1.5px;
    opacity: 0.78;
    margin-bottom: 6px;
  }
  .label.center {
    text-align: center;
  }

  .input-wrap {
    position: relative;
  }
  .clear-name-btn {
    position: absolute;
    right: 8px;
    top: 50%;
    transform: translateY(-50%);
    width: 24px;
    height: 24px;
    border-radius: 50%;
    border: none;
    background: rgba(255, 255, 255, 0.12);
    color: rgba(255, 255, 255, 0.72);
    font-family: 'Fredoka', sans-serif;
    font-size: 14px;
    font-weight: 700;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: all 0.2s;
    padding: 0;
    line-height: 1;
  }
  .clear-name-btn:hover {
    background: rgba(255, 68, 68, 0.25);
    color: #ff8888;
  }

  .input-field {
    min-height: 48px;
    width: 100%;
    padding: 10px 38px 10px 14px;
    font-family: 'Fredoka', sans-serif;
    font-size: 16px;
    font-weight: 600;
    text-align: center;
    letter-spacing: 2px;
    text-transform: uppercase;
    background: rgba(255, 255, 255, 0.06);
    border: 2px solid var(--glass-border);
    border-radius: 12px;
    color: #fff;
    outline: none;
    transition: all 0.2s;
  }
  .input-field:focus {
    border-color: var(--cyan);
    background: rgba(255, 255, 255, 0.1);
  }
  .input-field::placeholder {
    text-transform: none;
    letter-spacing: 1px;
    color: rgba(255, 255, 255, 0.6);
    font-size: 14px;
  }

  .toggle-row {
    display: flex;
    gap: 8px;
  }
  .toggle-btn {
    min-height: 48px;
    flex: 1;
    padding: 9px 6px;
    text-align: center;
    font-family: 'Fredoka', sans-serif;
    font-size: 14px;
    font-weight: 600;
    background: rgba(255, 255, 255, 0.04);
    border: 2px solid var(--glass-border);
    border-radius: 12px;
    color: var(--txt);
    cursor: pointer;
    transition: all 0.2s;
  }
  .toggle-btn:hover {
    background: rgba(255, 255, 255, 0.08);
  }
  .toggle-btn.selected {
    border-color: var(--cyan);
    background: rgba(0, 229, 255, 0.12);
    color: var(--cyan);
    box-shadow: 0 0 12px rgba(0, 229, 255, 0.15);
  }

  .time-row {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 14px;
  }
  .time-btn {
    width: 48px;
    height: 48px;
    border-radius: 10px;
    border: 2px solid var(--glass-border);
    background: var(--glass);
    color: #fff;
    font-size: 18px;
    font-weight: 700;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: all 0.2s;
    font-family: 'Fredoka', sans-serif;
  }
  .time-btn:hover {
    border-color: var(--cyan);
    background: rgba(0, 229, 255, 0.12);
  }
  .time-display {
    font-family: 'Fredoka', sans-serif;
    font-size: 22px;
    font-weight: 700;
    color: var(--orange);
    min-width: 50px;
    text-align: center;
  }

  .start-actions {
    margin-top: 20px;
  }
  .hint {
    font-size: 14px;
    opacity: 0.78;
    margin-top: 10px;
    letter-spacing: 1px;
    color: var(--orange);
    transition: all 0.2s;
  }
  .hint.ready {
    color: var(--txt);
    opacity: 0.78;
  }

  .divider {
    border-top: 1px solid var(--glass-border);
    margin: 18px auto 14px;
    max-width: 380px;
  }

  .scores-section {
    margin: 0 auto;
    max-width: 380px;
  }
  .no-scores {
    font-size: 14px;
    opacity: 0.78;
    padding: 12px;
    text-align: center;
  }
  .score-list {
    margin-bottom: 10px;
  }
  .score-row {
    display: flex;
    align-items: center;
    padding: 8px 12px;
    gap: 10px;
    border-radius: 10px;
  }
  .score-row.odd {
    background: rgba(255, 255, 255, 0.03);
  }
  .rank {
    font-family: 'Fredoka', sans-serif;
    font-size: 14px;
    font-weight: 700;
    width: 26px;
    text-align: center;
    flex-shrink: 0;
  }
  .score-info {
    flex: 1;
    text-align: left;
    min-width: 0;
  }
  .score-name {
    font-family: 'Fredoka', sans-serif;
    font-size: 14px;
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .score-name-row {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .edit-btn {
    font-family: 'Fredoka', sans-serif;
    font-size: 14px;
    font-weight: 600;
    padding: 1px 6px;
    border-radius: 6px;
    border: 1px solid transparent;
    background: transparent;
    color: rgba(255, 255, 255, 0.72);
    cursor: pointer;
    transition: all 0.2s;
    opacity: 0;
  }
  .score-row:hover .edit-btn {
    opacity: 1;
  }
  .edit-btn:hover {
    background: rgba(255, 255, 255, 0.08);
    border-color: var(--glass-border);
    color: rgba(255, 255, 255, 0.6);
  }
  .edit-name-input {
    font-family: 'Fredoka', sans-serif;
    font-size: 14px;
    font-weight: 600;
    padding: 2px 6px;
    background: rgba(255, 255, 255, 0.1);
    border: 1px solid var(--cyan);
    border-radius: 6px;
    color: #fff;
    outline: none;
    width: 100%;
    max-width: 120px;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }
  .score-meta {
    font-family: 'Nunito', sans-serif;
    font-size: 14px;
    opacity: 0.78;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .score-date {
    font-family: 'Nunito', sans-serif;
    font-size: 14px;
    opacity: 0.78;
  }
  .score-val {
    font-family: 'Fredoka', sans-serif;
    font-size: 15px;
    font-weight: 700;
    color: var(--gold);
    flex-shrink: 0;
  }

  .secondary-actions {
    display: flex;
    gap: 8px;
    justify-content: center;
    margin-top: 10px;
  }

  .quick-names {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
    justify-content: center;
    margin-top: 8px;
  }
  .name-chip {
    padding: 4px 12px;
    font-family: 'Fredoka', sans-serif;
    font-size: 14px;
    font-weight: 600;
    letter-spacing: 0.5px;
    background: rgba(255, 255, 255, 0.04);
    border: 1px solid var(--glass-border);
    border-radius: 20px;
    color: rgba(255, 255, 255, 0.72);
    cursor: pointer;
    transition: all 0.2s;
  }
  .name-chip:hover {
    background: rgba(255, 255, 255, 0.08);
    color: var(--txt);
  }
  .name-chip.active {
    border-color: var(--cyan);
    background: rgba(0, 229, 255, 0.1);
    color: var(--cyan);
  }
  /* Short screens (iPad in landscape): drop the hero emoji and tighten the gaps so the
     whole card fits without scrolling. */
  @media (max-height: 820px) {
    .card {
      padding-top: 24px;
      padding-bottom: 24px;
    }
    .emoji-hero {
      display: none;
    }
    .subtitle {
      margin-bottom: 14px;
    }
    .field {
      margin-bottom: 12px;
    }
    .start-actions {
      margin-top: 14px;
    }
    .divider {
      margin: 14px auto 10px;
    }
  }
</style>
