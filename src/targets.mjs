/**
 * IntentFrame Output Targets Configuration
 * Defines target output platforms for IntentFrame Studio
 */

export const targets = {
  web: {
    label: '웹사이트',
    hint: '브라우저에서 열리는 반응형 웹사이트를 만듭니다.',
    instruction:
      'Create a responsive website. Preserve keyboard navigation, accessible links, browser history and deep links.',
    width: 1280,
    height: 800,
    prototype: false,
  },
  'mobile-web': {
    label: '모바일 웹',
    hint: '스마트폰 브라우저와 터치 조작을 우선합니다.',
    instruction:
      'Prioritize mobile browsers. Include a device-width viewport, finger-friendly controls, safe areas and usable forms with the keyboard open.',
    width: 390,
    height: 844,
    prototype: false,
  },
  pwa: {
    label: '설치형 웹앱 (PWA)',
    hint: '홈 화면에서 실행하는 웹앱입니다. 기존 사이트의 매니페스트는 직접 연결해야 합니다.',
    instruction:
      'Create a web app for standalone display and touch. Preserve the managed manifest and loading script in generated templates. For existing apps verify the existing manifest. Do not invent offline caching or native features.',
    width: 390,
    height: 844,
    prototype: false,
  },
  ios: {
    label: 'iOS 앱',
    hint: '웹 시제품으로 화면과 흐름을 확인합니다. iOS 설치 파일은 생성하지 않습니다.',
    instruction:
      'Build an iOS-oriented web prototype. Respect safe areas, touch interaction and return navigation. No native build, signing or store submission.',
    width: 390,
    height: 844,
    prototype: true,
  },
  android: {
    label: 'Android 앱',
    hint: '웹 시제품으로 화면과 흐름을 확인합니다. Android 설치 파일은 생성하지 않습니다.',
    instruction:
      'Build an Android-oriented web prototype with touch controls, browser back behavior and system insets. No APK, AAB or store submission.',
    width: 390,
    height: 844,
    prototype: true,
  },
  desktop: {
    label: '데스크톱 앱',
    hint: '웹 시제품으로 화면과 흐름을 확인합니다. PC 설치 파일은 생성하지 않습니다.',
    instruction:
      'Build a desktop-oriented web prototype. Consider window resizing, mouse, keyboard shortcuts and focus. Do not emulate system capabilities or claim native packaging.',
    width: 1440,
    height: 900,
    prototype: true,
  },
}

/**
 * Returns target configuration for the specified value
 * @param {string} value - Target identifier ('web', 'mobile-web', 'pwa', 'ios', 'android', 'desktop')
 * @returns {Object} Target configuration object
 * @throws {Error} If target value is unknown or invalid
 */
export function targetFor(value = 'web') {
  if (typeof value !== 'string') {
    throw new Error('Invalid target value: must be a string')
  }

  const target = targets[value]

  if (!Object.hasOwn(targets, value)) {
    throw new Error(
      `Unknown target: "${value}". Valid targets are: ${Object.keys(targets).join(', ')}`,
    )
  }

  return target
}
