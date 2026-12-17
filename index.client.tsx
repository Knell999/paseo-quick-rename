import { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { usePaseo, useRpc, useWorkspace, useWorkspaceLayout, type PluginClientContext, type PluginHostProps,
  type PluginWorkspaceLayoutState,
  type PluginScreenProps, type PluginWorkspaceCommandContext } from "@getpaseo/plugin/client";
import { Modal, TextInput } from "@getpaseo/plugin/client/ui";
import { renameTab } from "./shared/rename";

const title = "워크스페이스 이름 변경";
const tabTitle = "현재 탭 이름 변경";
type Workspace = PluginWorkspaceCommandContext["workspace"];
type Target = { workspace: Workspace; tabId?: string };
type EditorProps = PluginHostProps & Target & { close(): void };

function findTab(layout: PluginWorkspaceLayoutState, tabId: string) {
  const tab = layout.tabs.find(t => t.id === tabId);
  if (!tab) return null;
  const kind = tab.panelId === "paseo/agent" ? "agent" : tab.panelId === "paseo/terminal" ? "terminal" : null;
  if (!kind) return null;
  const id = tab.params[kind + "Id"];
  return typeof id === "string" && id ? { kind, id, title: tab.title } as const : null;
}

function Editor({ workspace, tabId, close, theme, layout }: EditorProps) {
  const paseo = usePaseo();
  const saveTab = useRpc(renameTab);
  const panes = useWorkspaceLayout(workspace.id);
  // Keep the original target even if the focused pane changes while editing.
  const [tab] = useState(() => tabId ? findTab(panes.get(), tabId) : null);
  const label = tab ? (tab.kind === "agent" ? "에이전트 탭" : "터미널 탭") : "워크스페이스";
  const original = tab?.title ?? workspace.title ?? workspace.name;
  const [name, setName] = useState(original);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const colors = theme.colors;
  const fontSize = theme.fontSize?.base ?? 14;
  const next = name.trim();
  const disabled = !next || busy;

  async function save() {
    if (submitting.current || !next) return;
    if (next === original) return close();
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      if (tabId !== undefined) {
        const current = findTab(panes.get(), tabId);
        if (!tab || current?.id !== tab.id || current.kind !== tab.kind ||
            !(await saveTab({ workspaceId: workspace.id, kind: tab.kind, id: tab.id, title: next })).saved) {
          setError("탭을 찾을 수 없어요. 탭을 다시 선택해 주세요.");
          return;
        }
      } else {
        await paseo.workspaces.ref(workspace.ref).setTitle(next);
      }
    } catch {
      setError("이름을 저장하지 못했어요. 연결을 확인하고 다시 시도해 주세요.");
      return;
    } finally {
      submitting.current = false;
      setBusy(false);
    }
    close();
  }

  const padding = { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 8 };
  if (tabId !== undefined && !tab) {
    return (
      <Modal open title={tabTitle} onOpenChange={open => { if (!open) close(); }}>
        <Modal.Content contentContainerStyle={{ padding: 20, gap: 16 }}>
          <Text style={{ color: colors.foreground, fontSize }}>에이전트 또는 터미널 탭을 선택해 주세요.</Text>
          <Pressable accessibilityRole="button" onPress={close}
            style={{ ...padding, alignSelf: "flex-end", backgroundColor: colors.surface2 }}>
            <Text style={{ color: colors.foreground, fontSize }}>닫기</Text>
          </Pressable>
        </Modal.Content>
      </Modal>
    );
  }
  return (
    <Modal open title={label + " 이름 변경"} onOpenChange={open => { if (!open && !submitting.current) close(); }}>
      <Modal.Content contentContainerStyle={{ padding: layout.compact ? 16 : 24, gap: 14 }}>
        <Text numberOfLines={1} style={{ color: colors.foregroundMuted, fontSize: theme.fontSize?.sm ?? 13 }}>
          {tab ? workspace.title ?? workspace.name : workspace.projectDisplayName}
        </Text>
        <TextInput accessibilityLabel={label + " 이름"} autoFocus selectTextOnFocus
          editable={!busy} value={name} onChangeText={value => { setName(value); setError(""); }}
          onSubmitEditing={save} returnKeyType="done" autoCorrect={false}
          style={{ ...padding, borderWidth: 1, borderColor: colors.border,
            color: colors.foreground, backgroundColor: colors.surface0, fontSize }} />
        {!!error && <Text accessibilityRole="alert" style={{ fontSize, color: colors.statusDanger }}>
          {error}
        </Text>}
        <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8 }}>
          <Pressable accessibilityRole="button" disabled={busy} onPress={close}
            style={{ ...padding, backgroundColor: colors.surface2 }}>
            <Text style={{ fontSize, color: colors.foreground }}>취소</Text>
          </Pressable>
          <Pressable accessibilityRole="button" disabled={disabled} onPress={save}
            style={{ ...padding, backgroundColor: colors.accent, opacity: disabled ? 0.5 : 1 }}>
            <Text style={{ fontSize, color: colors.accentForeground }}>{busy ? "저장 중…" : "저장"}</Text>
          </Pressable>
        </View>
      </Modal.Content>
    </Modal>
  );
}

// A separate screen keeps the shortcut usable when the sidebar is unmounted.
function RenameScreen(props: PluginScreenProps) {
  const id = props.params.workspaceId;
  const workspace = useWorkspace(id);
  const close = () => props.navigation?.openWorkspace({ workspaceId: id, serverId: props.host.id });
  return workspace ? <Editor key={JSON.stringify([id, props.params.tabId])} {...props}
    workspace={workspace} tabId={props.params.tabId} close={close} /> :
    <Text style={{ color: props.theme.colors.foreground, padding: 20 }}>워크스페이스를 찾을 수 없어요.</Text>;
}

export default function contribute(client: PluginClientContext) {
  let show: ((target: Target) => void) | undefined;
  function DialogHost(props: PluginHostProps) {
    const [target, setTarget] = useState<Target | null>(null);
    useEffect(() => {
      show = setTarget;
      return () => { if (show === setTarget) show = undefined; };
    }, []);
    return target ? <Editor key={JSON.stringify([target.workspace.id, target.tabId])}
      {...props} {...target} close={() => setTarget(null)} /> : null;
  }

  const screen = client.addScreen({ id: "rename", title, Component: RenameScreen });
  const host = client.addSidebarFooterItem({ id: "dialog", title, Component: DialogHost });
  function open({ workspace, openScreen }: PluginWorkspaceCommandContext, tabId?: string) {
    if (show) show({ workspace, tabId });
    else openScreen({ screenId: "rename", params: {
      workspaceId: workspace.id, ...(tabId !== undefined ? { tabId } : {}),
    } });
  }
  const action = client.addAction({ id: "rename", title, context: "workspace", run: ctx => open(ctx) });
  const tabAction = client.addAction({
    id: "rename-tab", title: tabTitle, context: "workspace",
    run: ctx => open(ctx, ctx.workspaceLayout.get().focusedTabId ?? ""),
  });
  const binding = client.addKeybinding({ action: "rename", combo: "Ctrl+Alt+R" });
  const tabBinding = client.addKeybinding({ action: "rename-tab", combo: "Ctrl+Alt+N" });
  return () => { tabBinding(); binding(); tabAction(); action(); host(); screen(); };
}
