export type DiagnosticAnswer = "yes" | "no" | "unknown";

export type DiagnosticQuestionNode = {
  id: string;
  kind: "question";
  question: string;
  answers: Record<DiagnosticAnswer, string>;
};

export type DiagnosticResultNode = {
  id: string;
  kind: "result";
  diagnosis: string[];
  steps: string[];
  callForHelp: string;
};

export type DiagnosticNode = DiagnosticQuestionNode | DiagnosticResultNode;

export type DiagnosticFlow = {
  id: string;
  title: string;
  articleSlug: string;
  startNode: string;
  nodes: Record<string, DiagnosticNode>;
};

export const diagnosticAnswers: Array<{ id: DiagnosticAnswer; label: string }> = [
  { id: "yes", label: "Да" },
  { id: "no", label: "Нет" },
  { id: "unknown", label: "Не знаю" },
];

export const diagnosticFlows: DiagnosticFlow[] = [
  {
    id: "power",
    title: "Компьютер не включается",
    articleSlug: "computer-no-power",
    startNode: "power-indicator",
    nodes: {
      "power-indicator": {
        id: "power-indicator",
        kind: "question",
        question: "Загорается ли индикатор питания или зарядки?",
        answers: { yes: "power-screen", no: "power-outlet", unknown: "power-outlet" },
      },
      "power-screen": {
        id: "power-screen",
        kind: "question",
        question: "Слышно ли обычный звук запуска или вентилятор?",
        answers: { yes: "power-display-result", no: "power-start-result", unknown: "power-start-result" },
      },
      "power-outlet": {
        id: "power-outlet",
        kind: "question",
        question: "Проверено ли подключение в другой исправной розетке?",
        answers: { yes: "power-adapter-result", no: "power-socket-result", unknown: "power-socket-result" },
      },
      "power-display-result": {
        id: "power-display-result",
        kind: "result",
        diagnosis: ["Компьютер может запускаться, но изображение не выводится.", "Возможна проблема с экраном или подключением."],
        steps: ["Убедитесь, что экран включён и выбран нужный вход.", "Проверьте кабель монитора без усилия; не разбирайте корпус."],
        callForHelp: "Если изображение не появилось или на экране есть повреждения, обратитесь в сервис.",
      },
      "power-start-result": {
        id: "power-start-result",
        kind: "result",
        diagnosis: ["Питание поступает, но обычный запуск не подтверждён.", "Причина может быть в зарядном устройстве или самом компьютере."],
        steps: ["Подключите штатный адаптер и подождите несколько минут.", "Если запахло гарью, устройство сильно нагрелось или повреждён кабель — отключите питание и больше не включайте."],
        callForHelp: "Если штатный адаптер не помогает, нужна проверка специалиста.",
      },
      "power-adapter-result": {
        id: "power-adapter-result",
        kind: "result",
        diagnosis: ["Розетка работает, поэтому возможны проблемы с адаптером, кабелем или устройством."],
        steps: ["Проверьте, плотно ли соединены штатный адаптер и кабель.", "Не используйте повреждённый или неподходящий блок питания."],
        callForHelp: "Попросите специалиста проверить адаптер и разъём, если индикатор не загорается.",
      },
      "power-socket-result": {
        id: "power-socket-result",
        kind: "result",
        diagnosis: ["Питание могло не поступать из розетки или удлинителя.", "Если вы не уверены в исправности розетки, не проверяйте её разборкой."],
        steps: ["Проверьте выключатель удлинителя и подключение вилки.", "Для проверки используйте только заведомо исправную розетку без повреждений."],
        callForHelp: "Если розетка искрит, греется или пахнет гарью, прекратите использование и вызовите электрика.",
      },
    },
  },
  {
    id: "blue",
    title: "Появился синий экран",
    articleSlug: "blue-screen-first-aid",
    startNode: "blue-repeat",
    nodes: {
      "blue-repeat": {
        id: "blue-repeat",
        kind: "question",
        question: "Ошибка повторяется при каждом запуске?",
        answers: { yes: "blue-backup", no: "blue-once-result", unknown: "blue-backup" },
      },
      "blue-backup": {
        id: "blue-backup",
        kind: "question",
        question: "Есть ли свежая копия важных файлов?",
        answers: { yes: "blue-repeat-result", no: "blue-protect-data-result", unknown: "blue-protect-data-result" },
      },
      "blue-once-result": {
        id: "blue-once-result",
        kind: "result",
        diagnosis: ["Единичный сбой может быть временным.", "Если он не повторяется, срочное вмешательство может не понадобиться."],
        steps: ["Сохраните код ошибки, если он появится снова.", "Продолжайте работать только с сохранением важных файлов."],
        callForHelp: "Если ошибка повторится, компьютер перезапускается по кругу или есть важные несохранённые данные — попросите помощи.",
      },
      "blue-repeat-result": {
        id: "blue-repeat-result",
        kind: "result",
        diagnosis: ["Повторяющаяся ошибка может быть связана с драйвером, обновлением или устройством.", "Точный код ошибки поможет определить причину."],
        steps: ["Сфотографируйте код и текст ошибки.", "Не выбирайте незнакомый сброс или переустановку Windows."],
        callForHelp: "Если ошибка мешает запуску или возвращается, обратитесь к специалисту с фотографией кода.",
      },
      "blue-protect-data-result": {
        id: "blue-protect-data-result",
        kind: "result",
        diagnosis: ["При повторном сбое важно сначала защитить файлы.", "Неизвестный ремонт может привести к потере данных."],
        steps: ["Не выбирайте сброс, форматирование или переустановку.", "Если файлы доступны, сохраните копию на отдельный носитель."],
        callForHelp: "До ремонта или переустановки попросите специалиста сохранить важные данные.",
      },
    },
  },
  {
    id: "slow",
    title: "Компьютер работает медленно",
    articleSlug: "slow-computer",
    startNode: "slow-scope",
    nodes: {
      "slow-scope": {
        id: "slow-scope",
        kind: "question",
        question: "Медленно работают все программы, а не одна?",
        answers: { yes: "slow-restart", no: "slow-one-app", unknown: "slow-restart" },
      },
      "slow-restart": {
        id: "slow-restart",
        kind: "question",
        question: "Перезагружали компьютер после сохранения файлов?",
        answers: { yes: "slow-space", no: "slow-restart-result", unknown: "slow-restart-result" },
      },
      "slow-space": {
        id: "slow-space",
        kind: "question",
        question: "Есть ли свободное место на системном диске?",
        answers: { yes: "slow-update-result", no: "slow-storage-result", unknown: "slow-update-result" },
      },
      "slow-one-app": {
        id: "slow-one-app",
        kind: "result",
        diagnosis: ["Проблема может быть в одной программе или вкладке, а не во всём компьютере."],
        steps: ["Сохраните работу и закройте лишние вкладки.", "Проверьте, открывается ли другая знакомая программа."],
        callForHelp: "Если одна программа продолжает зависать, уточните её название и текст сообщения, затем попросите помощи.",
      },
      "slow-restart-result": {
        id: "slow-restart-result",
        kind: "result",
        diagnosis: ["Временная загрузка программ или обновлений могла замедлить работу."],
        steps: ["Сохраните файлы и выполните обычную перезагрузку.", "Дождитесь завершения обновлений; не выключайте питание во время их установки."],
        callForHelp: "Если после перезапуска замедление сохраняется, запишите, когда оно началось и какие программы открыты.",
      },
      "slow-update-result": {
        id: "slow-update-result",
        kind: "result",
        diagnosis: ["На скорость могут влиять фоновые обновления или большое число открытых программ."],
        steps: ["Проверьте, не выполняется ли обновление.", "Закройте только то, чем сейчас не пользуетесь."],
        callForHelp: "Не устанавливайте неизвестные «ускорители» и не отключайте защиту ради проверки.",
      },
      "slow-storage-result": {
        id: "slow-storage-result",
        kind: "result",
        diagnosis: ["На системном диске мало свободного места."],
        steps: ["Посмотрите объём свободного места в настройках хранилища.", "Удаляйте только знакомые ненужные файлы после резервного копирования."],
        callForHelp: "Если непонятно, какие файлы можно удалить, попросите помощи — не удаляйте системные папки.",
      },
    },
  },
  {
    id: "sound",
    title: "Нет звука",
    articleSlug: "no-sound-troubleshooting",
    startNode: "sound-scope",
    nodes: {
      "sound-scope": {
        id: "sound-scope",
        kind: "question",
        question: "Звука нет во всех приложениях?",
        answers: { yes: "sound-output", no: "sound-app", unknown: "sound-output" },
      },
      "sound-output": {
        id: "sound-output",
        kind: "question",
        question: "В настройках выбраны нужные динамики или наушники?",
        answers: { yes: "sound-connection", no: "sound-output-result", unknown: "sound-output-result" },
      },
      "sound-connection": {
        id: "sound-connection",
        kind: "question",
        question: "Кабель подключён или Bluetooth-наушники заряжены?",
        answers: { yes: "sound-service-result", no: "sound-connection-result", unknown: "sound-connection-result" },
      },
      "sound-app": {
        id: "sound-app",
        kind: "result",
        diagnosis: ["Возможно, звук отключён только в одном приложении или вкладке."],
        steps: ["Проверьте громкость в приложении.", "Убедитесь, что вкладка браузера не выключена."],
        callForHelp: "Если проблема осталась только в одной программе, уточните её название и версию.",
      },
      "sound-output-result": {
        id: "sound-output-result",
        kind: "result",
        diagnosis: ["Компьютер может отправлять звук на другое устройство."],
        steps: ["Выберите знакомые динамики или наушники в настройках звука.", "Проверьте громкость и отключение звука."],
        callForHelp: "Если нужное устройство не отображается, попросите помощи с настройками звука.",
      },
      "sound-service-result": {
        id: "sound-service-result",
        kind: "result",
        diagnosis: ["Если подключение в порядке, причина может быть в устройстве или настройке звука."],
        steps: ["Проверьте уровень громкости Windows и программы.", "Не устанавливайте драйверы с незнакомых сайтов."],
        callForHelp: "Если звук не появился, запишите модель наушников или компьютера и обратитесь к специалисту.",
      },
      "sound-connection-result": {
        id: "sound-connection-result",
        kind: "result",
        diagnosis: ["Возможна проблема с кабелем, зарядом или подключением устройства."],
        steps: ["Переподключите знакомый кабель без усилия.", "Для Bluetooth откройте список устройств и проверьте заряд."],
        callForHelp: "Если кабель повреждён или разъём шатается, не продолжайте подключение силой.",
      },
    },
  },
  {
    id: "internet",
    title: "Нет интернета",
    articleSlug: "no-internet-troubleshooting",
    startNode: "internet-other-devices",
    nodes: {
      "internet-other-devices": {
        id: "internet-other-devices",
        kind: "question",
        question: "Интернет пропал и на других устройствах в той же сети?",
        answers: { yes: "internet-router", no: "internet-device", unknown: "internet-airplane" },
      },
      "internet-router": {
        id: "internet-router",
        kind: "question",
        question: "На роутере горят обычные индикаторы подключения?",
        answers: { yes: "internet-provider-result", no: "internet-router-result", unknown: "internet-provider-result" },
      },
      "internet-device": {
        id: "internet-device",
        kind: "question",
        question: "Компьютер подключён к правильной сети Wi‑Fi?",
        answers: { yes: "internet-device-result", no: "internet-wifi-result", unknown: "internet-wifi-result" },
      },
      "internet-airplane": {
        id: "internet-airplane",
        kind: "question",
        question: "Не включён ли на компьютере режим «В самолёте»?",
        answers: { yes: "internet-airplane-result", no: "internet-provider-result", unknown: "internet-airplane-result" },
      },
      "internet-provider-result": {
        id: "internet-provider-result",
        kind: "result",
        diagnosis: ["Если сеть недоступна на нескольких устройствах, возможен сбой роутера или линии провайдера."],
        steps: ["Подождите минуту и проверьте индикаторы ещё раз.", "Не нажимайте Reset: он может сбросить настройки роутера."],
        callForHelp: "Если интернет не вернулся на всех устройствах, обратитесь к провайдеру.",
      },
      "internet-router-result": {
        id: "internet-router-result",
        kind: "result",
        diagnosis: ["Роутер включён, но подключение наружу может быть прервано."],
        steps: ["Проверьте сообщение о работах в приложении или на сайте провайдера.", "Если перезапускаете роутер, используйте только обычную кнопку питания."],
        callForHelp: "Если проблема затрагивает все устройства, позвоните провайдеру.",
      },
      "internet-device-result": {
        id: "internet-device-result",
        kind: "result",
        diagnosis: ["Если другие устройства работают, причина может быть в подключении этого компьютера."],
        steps: ["Проверьте, не включён ли режим «В самолёте».", "Отключите и включите Wi‑Fi обычным переключателем в настройках."],
        callForHelp: "Если сеть не появляется, попросите помощи с настройками адаптера.",
      },
      "internet-wifi-result": {
        id: "internet-wifi-result",
        kind: "result",
        diagnosis: ["Компьютер мог подключиться к другой сети или не подключиться вовсе."],
        steps: ["Выберите знакомую сеть и введите её пароль только в системном окне подключения.", "Не сбрасывайте роутер и не сообщайте пароль незнакомым людям."],
        callForHelp: "Если сеть не видна, проверьте её на телефоне или попросите помощи у владельца сети.",
      },
      "internet-airplane-result": {
        id: "internet-airplane-result",
        kind: "result",
        diagnosis: ["Сетевое подключение могло быть отключено режимом «В самолёте»."],
        steps: ["Проверьте переключатель режима в быстрых настройках.", "Если режим выключен, проверьте список доступных сетей Wi‑Fi."],
        callForHelp: "Если Wi‑Fi не включается, не удаляйте драйверы; обратитесь за помощью.",
      },
    },
  },
];
