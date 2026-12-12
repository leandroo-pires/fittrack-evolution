/**
 * "HUD" do treino na barra de notificações.
 * Notificação persistente que mostra o exercício/série atual e o estado (descanso, pausa, cardio),
 * com botões para Pausar/Retomar e +15s de descanso. Os botões são tratados pelo service worker
 * (public/sw.js), que repassa a ação ao app aberto.
 *
 * Importante: um site (PWA) não consegue atualizar a notificação a cada segundo com a tela
 * bloqueada. Por isso o texto usa HORÁRIOS ("descanso até 14:32"), que continuam corretos
 * mesmo quando o app está em segundo plano.
 */
export type NotifMode = "working" | "resting" | "paused" | "cardio";
export type WorkoutAction = "pause" | "resume" | "add-rest" | "open";

export interface WorkoutNotifInput {
  workoutId: string;
  workoutTitle: string;
  exerciseName: string;
  /** ex.: "Série 2 de 4" ou "Cardio" */
  setLabel: string;
  doneSets: number;
  totalSets: number;
  mode: NotifMode;
  /** fim do descanso/cardio (ms epoch), quando houver */
  untilTs?: number | null;
}

export const NOTIF_TAG = "ft-workout";

const clockTime = (ts: number) =>
  new Date(ts).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

export function buildWorkoutNotification(i: WorkoutNotifInput) {
  const progress = `${i.doneSets}/${i.totalSets} séries`;
  let status: string;
  let actions: { action: WorkoutAction; title: string }[];
  switch (i.mode) {
    case "paused":
      status = "⏸ Treino pausado";
      actions = [{ action: "resume", title: "▶ Retomar" }];
      break;
    case "resting":
      status = i.untilTs ? `⏱ Descanso até ${clockTime(i.untilTs)}` : "⏱ Descansando";
      actions = [
        { action: "pause", title: "⏸ Pausar" },
        { action: "add-rest", title: "＋15s" },
      ];
      break;
    case "cardio":
      status = i.untilTs ? `🏃 Cardio até ${clockTime(i.untilTs)}` : "🏃 Cardio em andamento";
      actions = [{ action: "pause", title: "⏸ Pausar" }];
      break;
    default:
      status = "💪 Em andamento";
      actions = [{ action: "pause", title: "⏸ Pausar" }];
  }
  return {
    title: `${i.workoutTitle} · ${progress}`,
    body: `${i.exerciseName} — ${i.setLabel}\n${status}`,
    actions,
  };
}

export const notificationsSupported = () =>
  typeof window !== "undefined" && "Notification" in window && "serviceWorker" in navigator;

export const notificationPermission = (): NotificationPermission | "unsupported" =>
  notificationsSupported() ? Notification.permission : "unsupported";

export async function requestNotificationPermission(): Promise<
  NotificationPermission | "unsupported"
> {
  if (!notificationsSupported()) return "unsupported";
  return Notification.requestPermission();
}

type RichOptions = NotificationOptions & {
  actions?: { action: string; title: string }[];
  renotify?: boolean;
};

export async function showWorkoutNotification(input: WorkoutNotifInput): Promise<void> {
  if (notificationPermission() !== "granted") return;
  const { title, body, actions } = buildWorkoutNotification(input);
  const options: RichOptions = {
    body,
    tag: NOTIF_TAG,
    renotify: false,
    silent: true,
    requireInteraction: true,
    icon: "/icons/icon-192.png",
    badge: "/icons/badge-96.png",
    data: { workoutId: input.workoutId, url: `/treino/${input.workoutId}` },
    actions,
  };
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (reg) await reg.showNotification(title, options);
    else new Notification(title, options); // dev/sem service worker: sem botões
  } catch {
    /* notificação é um extra; nunca deve quebrar o treino */
  }
}

export async function closeWorkoutNotification(): Promise<void> {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    const list = (await reg?.getNotifications({ tag: NOTIF_TAG })) ?? [];
    list.forEach((n) => n.close());
  } catch {
    /* ignora */
  }
}
