// helm.js — keyboard and mouse, converted into game coordinates.
// One job: listen, and hand the game a clean helm state. Route and wreck
// choices arrive as Digit1/Digit2 so the first decision is one keypress.

export function makeHelm(canvas) {
  const helm = {
    up: false, down: false, left: false, right: false,
    scanPressed: false, pausePressed: false, restartPressed: false,
    launchPressed: false, bankPressed: false, refuelPressed: false,
    choicePressed: 0, shipCycle: 0,
    mouseX: 0, mouseY: 0, clickX: null, clickY: null,
  };

  const keyMap = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
  };

  window.addEventListener('keydown', (e) => {
    if (keyMap[e.code] !== undefined) {
      helm[keyMap[e.code]] = true;
      e.preventDefault();
    }
    if (e.code === 'Space') {
      helm.scanPressed = true;
      e.preventDefault();
    }
    if (e.code === 'Digit1' || e.code === 'Numpad1') helm.choicePressed = 1;
    if (e.code === 'Digit2' || e.code === 'Numpad2') helm.choicePressed = 2;
    if (e.code === 'KeyP' || e.code === 'Escape') helm.pausePressed = true;
    if (e.code === 'KeyR') helm.restartPressed = true;
    if (e.code === 'Enter') helm.launchPressed = true;
    if (e.code === 'KeyB') helm.bankPressed = true;
    if (e.code === 'KeyF') helm.refuelPressed = true;
    if (e.code === 'Tab') {
      helm.shipCycle += 1;
      e.preventDefault();
    }
  });
  window.addEventListener('keyup', (e) => {
    if (keyMap[e.code] !== undefined) helm[keyMap[e.code]] = false;
  });

  const toGame = (clientX, clientY) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return { x: (clientX - rect.left) * scaleX, y: (clientY - rect.top) * scaleY };
  };

  canvas.addEventListener('mousemove', (e) => {
    const p = toGame(e.clientX, e.clientY);
    helm.mouseX = p.x;
    helm.mouseY = p.y;
  });
  canvas.addEventListener('click', (e) => {
    const p = toGame(e.clientX, e.clientY);
    helm.mouseX = p.x;
    helm.mouseY = p.y;
    helm.clickX = p.x;
    helm.clickY = p.y;
  });

  return helm;
}

// Edge-triggered flags are consumed once per frame by the game loop.
export function consumeHelm(helm) {
  const edges = {
    scan: helm.scanPressed,
    pause: helm.pausePressed,
    restart: helm.restartPressed,
    launch: helm.launchPressed,
    bank: helm.bankPressed,
    refuel: helm.refuelPressed,
    choice: helm.choicePressed,
    click: helm.clickX !== null ? { x: helm.clickX, y: helm.clickY } : null,
    shipCycle: helm.shipCycle,
  };
  helm.scanPressed = false;
  helm.pausePressed = false;
  helm.restartPressed = false;
  helm.launchPressed = false;
  helm.bankPressed = false;
  helm.refuelPressed = false;
  helm.choicePressed = 0;
  helm.clickX = null;
  helm.clickY = null;
  helm.shipCycle = 0;
  return edges;
}
