<script lang="ts">
  import { game } from '../stores/game.svelte';
  import { training } from '../stores/training.svelte';

  // Sky Typer runs inside the Tater Tot Academy hub at /sky-typer/. There the
  // hub is one Home Screen web app with no browser back button, so the landing
  // screen offers a way back to the games screen (/games/). Opened on its own, the button stays hidden.
  const inHub = window.location.pathname.startsWith('/sky-typer/');
</script>

{#if inHub && game.screen === 'landing' && training.screen === 'inactive'}
  <a class="hub-home" href="/games/">🏠 Home</a>
{/if}

<style>
  .hub-home {
    position: fixed;
    top: max(16px, env(safe-area-inset-top));
    left: max(16px, env(safe-area-inset-left));
    z-index: 1000;
    padding: 10px 18px;
    border-radius: 999px;
    background: var(--glass);
    border: 1px solid var(--glass-border);
    color: var(--txt);
    font-family: 'Fredoka', sans-serif;
    font-size: 18px;
    font-weight: 600;
    text-decoration: none;
    backdrop-filter: blur(8px);
    -webkit-backdrop-filter: blur(8px);
  }

  .hub-home:active {
    transform: scale(0.96);
  }
</style>
