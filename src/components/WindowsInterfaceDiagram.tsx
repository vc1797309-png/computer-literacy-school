import type { WindowsDiagramKind } from "@/data/library";

const descriptions: Record<WindowsDiagramKind, string> = {
  explorer: "Проводник: слева расположена навигация, сверху адрес и поиск, в основной области — список файлов и папок.",
  "installer-language": "Установщик Windows: схема выбора языка, формата времени и раскладки клавиатуры.",
  "installer-disk": "Установщик Windows: схема списка дисков. Не удаляйте и не форматируйте разделы, если не уверены, где хранятся данные.",
  "boot-usb": "Официальный инструмент создания носителя: выбран USB-накопитель; перед продолжением его содержимое будет очищено.",
  "boot-complete": "Подготовка USB-носителя завершена. Дождитесь сообщения инструмента и безопасно извлеките накопитель.",
  "windows-update": "Параметры Windows: раздел Центра обновления и кнопка проверки обновлений.",
};

function ExplorerDiagram() {
  return (
    <div className="windows-diagram__window windows-diagram__explorer">
      <div className="windows-diagram__titlebar"><span className="windows-diagram__window-mark" />Проводник</div>
      <div className="windows-diagram__toolbar">
        <span aria-hidden="true">←</span><span aria-hidden="true">→</span>
        <span className="windows-diagram__address">Этот компьютер</span>
        <span className="windows-diagram__search">Поиск</span>
      </div>
      <div className="windows-diagram__explorer-body">
        <div className="windows-diagram__sidebar">
          <span>Главная</span><span>Загрузки</span><strong>Документы</strong><span>Изображения</span>
        </div>
        <div className="windows-diagram__file-list">
          <div className="windows-diagram__file-heading"><span>Имя</span><span>Тип</span></div>
          <div><span className="windows-diagram__folder-mark" />Документы<span>Папка</span></div>
          <div><span className="windows-diagram__folder-mark" />Изображения<span>Папка</span></div>
          <div><span className="windows-diagram__file-mark" />Заметки.txt<span>Текст</span></div>
        </div>
      </div>
    </div>
  );
}

function InstallerDiagram({ kind }: { kind: WindowsDiagramKind }) {
  if (kind === "installer-language") {
    return (
      <div className="windows-diagram__setup">
        <div className="windows-diagram__setup-mark">Windows · установка</div>
        <strong>Параметры установки</strong>
        <label>Язык установки <span>Русский</span></label>
        <label>Формат времени <span>По региону</span></label>
        <label>Раскладка клавиатуры <span>Русская</span></label>
        <div className="windows-diagram__button-row"><span>Назад</span><b>Далее</b></div>
      </div>
    );
  }

  if (kind === "installer-disk") {
    return (
      <div className="windows-diagram__setup windows-diagram__setup-disk">
        <div className="windows-diagram__setup-mark">Windows · установка</div>
        <strong>Выбор места установки</strong>
        <p>Список дисков и разделов может отличаться на каждом компьютере.</p>
        <div className="windows-diagram__disk-row"><span>Диск 0 · разделы</span><span>Размер указан системой</span></div>
        <div className="windows-diagram__disk-row"><span>Другой накопитель</span><span>Проверьте модель и объём</span></div>
        <div className="windows-diagram__safe-warning">Не удаляйте и не форматируйте разделы без проверенной резервной копии.</div>
      </div>
    );
  }

  return null;
}

function BootUsbDiagram({ kind }: { kind: WindowsDiagramKind }) {
  const complete = kind === "boot-complete";
  return (
    <div className="windows-diagram__setup windows-diagram__boot">
      <div className="windows-diagram__setup-mark">Официальный инструмент Microsoft</div>
      <strong>{complete ? "Носитель подготовлен" : "Выберите носитель"}</strong>
      {complete ? (
        <>
          <div className="windows-diagram__completion-track"><span /></div>
          <p>Дождитесь финального сообщения, затем безопасно извлеките USB-накопитель.</p>
        </>
      ) : (
        <>
          <div className="windows-diagram__choice is-selected"><i />USB-устройство</div>
          <div className="windows-diagram__choice"><i />ISO-файл</div>
          <div className="windows-diagram__safe-warning">Выбранный USB-накопитель будет очищен. Сначала сохраните его файлы.</div>
        </>
      )}
    </div>
  );
}

function UpdateDiagram() {
  return (
    <div className="windows-diagram__settings">
      <aside><strong>Параметры</strong><span>Система</span><span>Сеть и Интернет</span><b>Центр обновления</b></aside>
      <div>
        <strong>Центр обновления Windows</strong>
        <p>Состояние и доступные обновления</p>
        <span className="windows-diagram__update-button">Проверить наличие обновлений</span>
        <small>Надписи и расположение элементов зависят от версии Windows.</small>
      </div>
    </div>
  );
}

export function WindowsInterfaceDiagram({
  kind,
  label,
}: {
  kind: WindowsDiagramKind;
  label: string;
}) {
  return (
    <figure className="windows-diagram">
      <div className={`windows-diagram__canvas is-${kind}`} role="img" aria-label={descriptions[kind]}>
        <div className="windows-diagram__canvas-inner" aria-hidden="true">
          {kind === "explorer" && <ExplorerDiagram />}
          {(kind === "installer-language" || kind === "installer-disk") && <InstallerDiagram kind={kind} />}
          {(kind === "boot-usb" || kind === "boot-complete") && <BootUsbDiagram kind={kind} />}
          {kind === "windows-update" && <UpdateDiagram />}
        </div>
      </div>
      <figcaption className="windows-diagram__caption">
        <span>Учебная схема — не снимок экрана</span>
        {label}
      </figcaption>
    </figure>
  );
}
