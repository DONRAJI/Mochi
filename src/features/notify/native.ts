/**
 * Capacitor 셸 브릿지 접근 — **npm 패키지를 import하지 않는다.**
 *
 * 왜: 셸은 원격 URL 모드라 이 웹앱을 그대로 로드하고, Capacitor 런타임은 셸이
 * `window.Capacitor`로 **주입**한다. `@capacitor/push-notifications`를 웹에서 import하면
 * 브라우저 사용자에게도 내려가는 죽은 코드가 되고 새 의존성만 는다. 주입된 객체를 직접
 * 쓰면 웹 번들 의존성 0으로 같은 일을 한다. (셸 전용 패키지는 native/ 폴더에만 존재.)
 *
 * 타입은 우리가 실제로 부르는 표면만 최소로 선언한다 — 셸 SDK 타입을 끌어오지 않으려고.
 */

interface PermissionStatus {
  receive: "prompt" | "prompt-with-rationale" | "granted" | "denied";
}

/**
 * 리스너 해제 핸들. `remove()`가 Promise를 줄 수도, 아무것도 안 줄 수도 있다.
 */
export interface ListenerHandle {
  remove: () => void | Promise<void>;
}

/**
 * ⚠️ `addListener`의 반환 형태가 두 가지다.
 * - **셸이 주입한 브릿지**(우리가 쓰는 방식): 핸들을 **동기로** 반환
 * - npm 패키지(@capacitor/*) 계층: `Promise<핸들>`로 감싸서 반환
 * 후자만 가정하고 `.then()`을 붙였다가 "addListener(...).then is not a function"으로
 * 앱이 통째로 에러 화면에 빠졌었다. 아래 헬퍼로 양쪽을 모두 수용한다.
 */
type MaybePromise<T> = T | Promise<T>;

function isThenable<T>(v: MaybePromise<T>): v is Promise<T> {
  return typeof (v as Promise<T>)?.then === "function";
}

/** addListener 결과를 형태와 무관하게 핸들로 정규화. */
async function toHandle(res: MaybePromise<ListenerHandle>): Promise<ListenerHandle> {
  return isThenable(res) ? await res : res;
}

/** 해제 — remove()가 Promise든 아니든, 실패해도 조용히 넘어간다. */
export function removeHandle(h: ListenerHandle): void {
  try {
    void Promise.resolve(h.remove()).catch(() => {});
  } catch {
    // 이미 해제됐거나 브릿지가 사라짐 — 무시
  }
}

interface PushNotificationsPlugin {
  checkPermissions(): MaybePromise<PermissionStatus>;
  requestPermissions(): MaybePromise<PermissionStatus>;
  register(): MaybePromise<void>;
  unregister(): MaybePromise<void>;
  addListener(
    event: "registration",
    fn: (token: { value: string }) => void,
  ): MaybePromise<ListenerHandle>;
  addListener(event: "registrationError", fn: (err: unknown) => void): MaybePromise<ListenerHandle>;
  /** 알림을 탭했을 때 — data.url로 이동시킨다(서버 fcm.ts가 실어 보낸 값). */
  addListener(
    event: "pushNotificationActionPerformed",
    fn: (e: { notification?: { data?: Record<string, string> } }) => void,
  ): MaybePromise<ListenerHandle>;
}

/** 셸이 주입하는 나머지 플러그인 — 우리가 부르는 표면만 최소 선언. */
interface AppPlugin {
  addListener(
    event: "backButton",
    fn: (e: { canGoBack: boolean }) => void,
  ): MaybePromise<ListenerHandle>;
  addListener(event: "appUrlOpen", fn: (e: { url: string }) => void): MaybePromise<ListenerHandle>;
  getLaunchUrl?(): MaybePromise<{ url?: string } | undefined>;
  exitApp(): MaybePromise<void>;
}

interface BrowserPlugin {
  open(options: { url: string }): MaybePromise<void>;
}

interface SplashScreenPlugin {
  hide(): MaybePromise<void>;
}

interface CapacitorBridge {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  Plugins?: {
    PushNotifications?: PushNotificationsPlugin;
    App?: AppPlugin;
    Browser?: BrowserPlugin;
    SplashScreen?: SplashScreenPlugin;
    MochiTableWidget?: {
      update(options: { png: string }): MaybePromise<void>;
      clear(): MaybePromise<void>;
    };
  };
}

declare global {
  interface Window {
    Capacitor?: CapacitorBridge;
  }
}

/**
 * 기기에 남기는 FCM 토큰 — 플러그인이 '이미 등록됐나'를 질의할 방법을 주지 않아서,
 * 설정 화면이 켜짐/꺼짐을 판단하는 근거로 쓴다. 토큰은 비밀이 아니라 기기 식별자다.
 */
export const NATIVE_TOKEN_KEY = "mochi_push_token";

/** 네이티브 셸 안에서 도는 중인가 (브라우저면 false). */
export function isNativeApp(): boolean {
  if (typeof window === "undefined") return false;
  return window.Capacitor?.isNativePlatform?.() === true;
}

export function nativePlatform(): "android" | "ios" {
  return window.Capacitor?.getPlatform?.() === "ios" ? "ios" : "android";
}

function plugin(): PushNotificationsPlugin | null {
  return window.Capacitor?.Plugins?.PushNotifications ?? null;
}

/**
 * 리스너 등록의 공통 안전 경로 — 플러그인이 없거나(브라우저) 등록이 실패해도 던지지 않고
 * null을 돌려준다. 반환 형태(동기 핸들 vs Promise)도 여기서 흡수한다.
 *
 * 제네릭 대신 느슨한 시그니처를 쓰는 이유: 플러그인마다 이벤트 이름·콜백 타입이 달라
 * 정확한 오버로드를 재현하려면 셸 SDK 타입을 통째로 들여와야 하는데, 그러면 이 파일의
 * 존재 이유(웹 번들 의존성 0)가 사라진다. 호출부에서 타입이 맞춰지므로 여기선 위임만 한다.
 */
export async function listenNative<E extends string, A>(
  target:
    | { addListener: (event: E, fn: (arg: A) => void) => MaybePromise<ListenerHandle> }
    | undefined,
  event: E,
  fn: (arg: A) => void,
): Promise<ListenerHandle | null> {
  if (!target?.addListener) return null;
  try {
    return await toHandle(target.addListener(event, fn));
  } catch {
    return null; // 브릿지가 이 이벤트를 모르는 경우 등 — 기능만 조용히 빠진다
  }
}

/** 셸 플러그인 접근자 — 브라우저에선 전부 undefined라 호출부가 옵셔널 체이닝으로 넘긴다. */
export function nativePlugins() {
  const p = typeof window === "undefined" ? undefined : window.Capacitor?.Plugins;
  return {
    push: p?.PushNotifications,
    app: p?.App,
    browser: p?.Browser,
    splash: p?.SplashScreen,
    tableWidget: p?.MochiTableWidget,
  };
}

/**
 * 네이티브 푸시 등록 → FCM 토큰을 받아 돌려준다.
 *
 * 토큰은 `register()`의 반환값이 아니라 **'registration' 이벤트로 비동기 도착**하므로,
 * 리스너를 먼저 걸고 기다린다. 응답이 없을 때 UI가 영영 "켜는 중…"에 머물지 않게 타임아웃.
 */
export async function registerNativePush(timeoutMs = 15_000): Promise<string> {
  const push = plugin();
  if (!push) throw new Error("잠깐 준비가 안 됐어요. 다음에 다시 볼까요?");

  let status = await push.checkPermissions();
  if (status.receive !== "granted") status = await push.requestPermissions();
  if (status.receive !== "granted") {
    throw new Error("알림을 허용해 주시면 켤 수 있어요.");
  }

  return new Promise<string>((resolve, reject) => {
    let settled = false;
    const handles: ListenerHandle[] = [];
    const cleanup = () => handles.forEach(removeHandle);

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error("잠깐 안 됐어요. 다시 해볼까요?"));
    }, timeoutMs);

    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cleanup();
      fn();
    };

    void (async () => {
      try {
        handles.push(
          await toHandle(push.addListener("registration", (t) => finish(() => resolve(t.value)))),
          await toHandle(
            push.addListener("registrationError", () =>
              finish(() => reject(new Error("잠깐 안 됐어요. 다시 해볼까요?"))),
            ),
          ),
        );
        await push.register();
      } catch {
        finish(() => reject(new Error("잠깐 안 됐어요. 다시 해볼까요?")));
      }
    })();
  });
}

/**
 * 앱을 열 때마다 기기의 알림 상태를 서버와 맞춘다 — **리마인더를 켜 둔 기기만**(저장된 토큰이 있을 때).
 *
 * 왜: '켜짐' 표시는 기기에 남긴 토큰으로만 판단하는데, 서버 쪽 토큰은 기기 모르게 사라질 수 있다.
 * - 유휴 자동 로그아웃(로그인 유지 안 함, 30분+)이 서버 로그아웃을 부르면 계정의 토큰이 지워진다
 * - FCM이 토큰을 바꾸면 옛 토큰은 발송 때 404로 정리된다(push.service)
 * 그러면 설정엔 "받는 중이에요"인데 알림은 영영 안 왔다. 앱을 열 때 현재 토큰을 다시 받아 등록하면
 * 스스로 복구된다(서버는 upsert라 같은 토큰이면 변화 없음).
 * - 휴대폰 설정에서 알림 권한을 끈 경우: 저장된 토큰을 지워 설정 화면도 '꺼짐'으로 맞춘다.
 * - 로그인 전(401)·일시 오류: 조용히 넘기고 다음 실행 때 다시(토큰은 그대로 둔다).
 * 사용자가 직접 로그아웃하면 releaseNativePushToken이 토큰을 지우므로 여기서 되살리지 않는다.
 */
export async function resyncNativePush(
  sendToServer: (token: string) => Promise<unknown>,
): Promise<void> {
  if (!isNativeApp()) return;
  const push = plugin();
  if (!push) return;
  try {
    if (!localStorage.getItem(NATIVE_TOKEN_KEY)) return;
    const status = await push.checkPermissions();
    if (status.receive !== "granted") {
      localStorage.removeItem(NATIVE_TOKEN_KEY);
      return;
    }
    const token = await registerNativePush();
    await sendToServer(token);
    localStorage.setItem(NATIVE_TOKEN_KEY, token);
  } catch {
    // 로그인 전이거나 잠깐 연결이 안 됨 — 다음에 앱을 열 때 다시 맞춘다
  }
}

/** 네이티브 푸시 해지 (기기 쪽). 서버 토큰 삭제는 호출부가 따로 한다. */
export async function unregisterNativePush(): Promise<void> {
  try {
    await plugin()?.unregister();
  } catch {
    // 이미 해지됐거나 브릿지 없음 — 무시
  }
}

/**
 * 로그아웃 시 이 기기의 푸시 토큰을 서버에서 떼어낸다.
 * 브라우저에선 아무것도 하지 않고, 실패해도 로그아웃을 막지 않는다.
 */
export async function releaseNativePushToken(): Promise<void> {
  if (!isNativeApp()) return;
  const token = localStorage.getItem(NATIVE_TOKEN_KEY);
  if (!token) return;
  try {
    const { unregisterDevice } = await import("./api/notify.api");
    await unregisterDevice(token);
  } catch {
    // 서버에 못 알려도 기기 쪽 정리는 계속 — 다음 로그인 때 토큰이 새 주인으로 갱신된다.
  }
  await unregisterNativePush();
  localStorage.removeItem(NATIVE_TOKEN_KEY);
}
