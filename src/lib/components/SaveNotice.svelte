<script lang="ts">
  import { game } from "../stores/game.svelte";
  import { saveStatus } from "../utils/storage.svelte";
  import { training } from "../stores/training.svelte";

  // Never over the play field or the on-screen keyboard: it waits for the next menu or results screen.
  let playing = $derived(
    game.screen === "game" || game.screen === "levelTransition" || training.screen === "lesson",
  );
</script>

<div class="wrap" role="alert">
  {#if saveStatus.failed && !playing}
    <p class="notice">
      <span aria-hidden="true">⚠️</span>
      This device isn't letting Sky Typer save, so new scores, words and progress may be lost.
    </p>
  {/if}
</div>

<style>
  .wrap {
    position: fixed;
    z-index: 400;
    left: 16px;
    right: 16px;
    bottom: calc(16px + env(safe-area-inset-bottom));
    display: flex;
    justify-content: center;
    pointer-events: none;
  }
  .notice {
    max-width: 480px;
    padding: 12px 16px;
    font-family: "Fredoka", sans-serif;
    font-size: 15px;
    line-height: 1.4;
    color: var(--txt);
    background: var(--sky-top);
    border: 1px solid var(--orange);
    border-radius: 14px;
  }
</style>
