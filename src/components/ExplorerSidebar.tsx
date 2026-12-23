import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Folder,
  FolderOpen,
  FileCode,
  FileImage,
  FileText,
  FilePlus,
  FolderPlus,
  Upload,
  MoreVertical,
  ChevronRight,
  ChevronDown,
  Files,
  Trash2,
  Edit2,
  Copy,
  Download,
  AlertTriangle,
  X,
  Check,
  ChevronsUpDown,
  Plus,
  GraduationCap,
  HardDrive,
  RefreshCw,
  Unlink,
  RotateCcw,
  Music,
  Film,
} from 'lucide-react';
import {
  ExerciseCheckResult,
  FileKind,
  LearningExercise,
  LearningProgress,
  Project,
  ProjectFile,
  UILanguage,
} from '../types/editor';
import { normalizePath, getParentPath, detectFileKind, sanitizeFolderName } from '../utils/pathUtils';
import { findReferencesToImage } from '../utils/previewRewriter';
import { t, isRtlLanguage } from '../utils/i18n';
import { LearnPanel } from './LearnPanel';

interface ExplorerSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  activeTab: 'explorer' | 'learn';
  onChangeTab: (tab: 'explorer' | 'learn') => void;
  projects: Project[];
  activeProject: Project;
  onSelectProject: (projectId: string) => void;
  onCreateProject: (name: string, options?: { createDeviceFolder?: boolean }) => void;
  onRenameProject: (projectId: string, newName: string) => void;
  onDuplicateProject: (projectId: string) => void;
  onDeleteProject: (projectId: string) => void;
  onExportProjectZip: () => void;
  onRequestResetStarter: () => void;
  files: ProjectFile[];
  activeFileId: string | null;
  onSelectFile: (fileId: string) => void;
  onCreateFile: (path: string, kind: FileKind, initialContent?: string, blob?: Blob) => void;
  onRenameFile: (fileId: string, newPath: string) => void;
  onDeleteFile: (fileId: string) => void;
  onRenameFolder: (oldFolderPath: string, newFolderPath: string) => void;
  onDeleteFolder: (folderPath: string) => void;
  onDuplicateFile: (fileId: string) => void;
  onMoveFile: (fileId: string, targetFolderPath: string) => void;
  onUploadFiles: (fileList: FileList, targetFolder?: string) => void;
  // Local disk 2-way folder sync
  fsSupported: boolean;
  linkedFolderName: string | null;
  workspaceRootName?: string | null;
  onSelectWorkspaceRoot?: () => Promise<string | null>;
  onOpenLocalFolder: () => void;
  onPullFromLocalFolder: () => void;
  onPushToLocalFolder: () => void;
  onUnlinkLocalFolder: () => void;
  // Learning mode props
  learnActiveExercise: LearningExercise | null;
  learnProgress: LearningProgress;
  learnCheckResults: ExerciseCheckResult[] | null;
  learnCheckErrors?: string[];
  learnTimedOut?: boolean;
  learnJustCompleted: boolean;
  learnIsChecking: boolean;
  onLearnSelectExercise: (ex: LearningExercise) => void;
  onLearnExitExercise: () => void;
  onLearnCheckSolution: () => void;
  onLearnResetExercise: () => void;
  onLearnNextExercise: () => void;
  width: number;
  onWidthChange: (newWidth: number) => void;
  language: UILanguage;
  isDark: boolean;
}

interface TreeNode {
  name: string;
  path: string;
  isFolder: boolean;
  file?: ProjectFile;
  children: TreeNode[];
}

export const ExplorerSidebar: React.FC<ExplorerSidebarProps> = ({
  isOpen,
  onClose,
  activeTab,
  onChangeTab,
  projects,
  activeProject,
  onSelectProject,
  onCreateProject,
  onRenameProject,
  onDuplicateProject,
  onDeleteProject,
  onExportProjectZip,
  onRequestResetStarter,
  files,
  activeFileId,
  onSelectFile,
  onCreateFile,
  onRenameFile,
  onDeleteFile,
  onRenameFolder,
  onDeleteFolder,
  onDuplicateFile,
  onMoveFile,
  onUploadFiles,
  fsSupported,
  linkedFolderName,
  workspaceRootName,
  onSelectWorkspaceRoot,
  onOpenLocalFolder,
  onPullFromLocalFolder,
  onPushToLocalFolder,
  onUnlinkLocalFolder,
  learnActiveExercise,
  learnProgress,
  learnCheckResults,
  learnCheckErrors,
  learnTimedOut,
  learnJustCompleted,
  learnIsChecking,
  onLearnSelectExercise,
  onLearnExitExercise,
  onLearnCheckSolution,
  onLearnResetExercise,
  onLearnNextExercise,
  width,
  onWidthChange,
  language,
  isDark,
}) => {
  const isRtl = isRtlLanguage(language);
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set(['']));
  const [isProjectDropdownOpen, setIsProjectDropdownOpen] = useState(false);
  const [projectActionModal, setProjectActionModal] = useState<{
    type: 'create' | 'rename' | 'delete';
    projectId?: string;
    initialValue?: string;
  } | null>(null);
  const [modalInputValue, setModalInputValue] = useState('');
  const [createInDeviceFolder, setCreateInDeviceFolder] = useState<boolean>(true);

  const [inlineAction, setInlineAction] = useState<{
    type: 'newFile' | 'newFolder' | 'rename' | 'renameFolder';
    parentFolder: string;
    fileId?: string;
    folderPath?: string;
    initialName?: string;
  } | null>(null);
  const [inlineValue, setInlineValue] = useState('');

  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    node: TreeNode;
  } | null>(null);

  const [deleteConfirm, setDeleteConfirm] = useState<{
    file: ProjectFile;
    references: string[];
  } | null>(null);

  const [folderDeleteConfirm, setFolderDeleteConfirm] = useState<{
    folderPath: string;
    fileCount: number;
  } | null>(null);

  const [draggedFileId, setDraggedFileId] = useState<string | null>(null);
  const [dragOverFolder, setDragOverFolder] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const targetUploadFolderRef = useRef<string>('');
  const isResizingRef = useRef(false);
  const longPressTimerRef = useRef<any>(null);

  const fileTree = useMemo(() => {
    const root: TreeNode = { name: '', path: '', isFolder: true, children: [] };
    const sortedFiles = [...files].sort((a, b) => (a.path || a.name).localeCompare(b.path || b.name));

    for (const file of sortedFiles) {
      const fullPath = normalizePath(file.path || file.name);
      const segments = fullPath.split('/');
      let current = root;

      for (let i = 0; i < segments.length; i++) {
        const seg = segments[i];
        const isLast = i === segments.length - 1;
        const currentPath = segments.slice(0, i + 1).join('/');

        if (isLast) {
          current.children.push({
            name: seg,
            path: currentPath,
            isFolder: false,
            file,
            children: [],
          });
        } else {
          let folderNode = current.children.find((c) => c.isFolder && c.name === seg);
          if (!folderNode) {
            folderNode = {
              name: seg,
              path: currentPath,
              isFolder: true,
              children: [],
            };
            current.children.push(folderNode);
          }
          current = folderNode;
        }
      }
    }

    const sortChildren = (node: TreeNode) => {
      node.children.sort((a, b) => {
        if (a.isFolder === b.isFolder) {
          return a.name.localeCompare(b.name);
        }
        return a.isFolder ? -1 : 1;
      });
      node.children.forEach(sortChildren);
    };

    sortChildren(root);
    return root;
  }, [files]);

  useEffect(() => {
    if (!activeFileId) return;
    const activeFile = files.find((f) => f.id === activeFileId);
    if (!activeFile) return;

    const path = normalizePath(activeFile.path || activeFile.name);
    const segments = path.split('/');
    if (segments.length > 1) {
      setExpandedFolders((prev) => {
        const next = new Set(prev);
        let acc = '';
        for (let i = 0; i < segments.length - 1; i++) {
          acc = acc ? `${acc}/${segments[i]}` : segments[i];
          next.add(acc);
        }
        return next;
      });
    }
  }, [activeFileId, files]);

  const handleResizeStart = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    isResizingRef.current = true;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const onMove = (moveEvent: MouseEvent | TouchEvent) => {
      if (!isResizingRef.current) return;
      const clientX = 'touches' in moveEvent ? moveEvent.touches[0].clientX : moveEvent.clientX;
      const rawWidth = isRtl ? window.innerWidth - clientX : clientX;
      const newWidth = Math.min(Math.max(rawWidth, 200), 420);
      onWidthChange(newWidth);
    };

    const onEnd = () => {
      isResizingRef.current = false;
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onEnd);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onEnd);
    window.addEventListener('touchmove', onMove);
    window.addEventListener('touchend', onEnd);
  };

  useEffect(() => {
    const handleOutsideClick = () => {
      setContextMenu(null);
      setIsProjectDropdownOpen(false);
    };
    window.addEventListener('click', handleOutsideClick);
    return () => window.removeEventListener('click', handleOutsideClick);
  }, []);

  const toggleFolder = (path: string) => {
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
  };

  const collapseAllFolders = () => {
    setExpandedFolders(new Set());
  };

  const startCreateFile = (parentFolder = '') => {
    if (parentFolder) {
      setExpandedFolders((prev) => new Set(prev).add(parentFolder));
    }
    setInlineAction({ type: 'newFile', parentFolder });
    setInlineValue('');
  };

  const startCreateFolder = (parentFolder = '') => {
    if (parentFolder) {
      setExpandedFolders((prev) => new Set(prev).add(parentFolder));
    }
    setInlineAction({ type: 'newFolder', parentFolder });
    setInlineValue('');
  };

  const startRename = (node: TreeNode) => {
    if (node.isFolder) {
      setInlineAction({
        type: 'renameFolder',
        parentFolder: getParentPath(node.path),
        folderPath: node.path,
        initialName: node.name,
      });
      setInlineValue(node.name);
      return;
    }
    if (!node.file) return;
    setInlineAction({
      type: 'rename',
      parentFolder: getParentPath(node.path),
      fileId: node.file.id,
      initialName: node.name,
    });
    setInlineValue(node.name);
  };

  const handleInlineSubmit = () => {
    if (!inlineAction) return;
    const cleanName = inlineValue.trim().replace(/[\\/]/g, '');
    if (!cleanName) {
      setInlineAction(null);
      return;
    }

    if (inlineAction.type === 'newFile') {
      const targetPath = inlineAction.parentFolder
        ? `${inlineAction.parentFolder}/${cleanName}`
        : cleanName;
      const kind = detectFileKind(cleanName);
      onCreateFile(targetPath, kind);
    } else if (inlineAction.type === 'newFolder') {
      const targetPath = inlineAction.parentFolder
        ? `${inlineAction.parentFolder}/${cleanName}/.keep`
        : `${cleanName}/.keep`;
      onCreateFile(targetPath, 'text', '');
      const folderFullPath = inlineAction.parentFolder
        ? `${inlineAction.parentFolder}/${cleanName}`
        : cleanName;
      setExpandedFolders((prev) => new Set(prev).add(folderFullPath));
    } else if (inlineAction.type === 'rename' && inlineAction.fileId) {
      const targetPath = inlineAction.parentFolder
        ? `${inlineAction.parentFolder}/${cleanName}`
        : cleanName;
      onRenameFile(inlineAction.fileId, targetPath);
    } else if (inlineAction.type === 'renameFolder' && inlineAction.folderPath) {
      const targetPath = inlineAction.parentFolder
        ? `${inlineAction.parentFolder}/${cleanName}`
        : cleanName;
      onRenameFolder(inlineAction.folderPath, targetPath);
    }

    setInlineAction(null);
    setInlineValue('');
  };

  const handleDeleteWithConfirm = (file: ProjectFile) => {
    const refs = findReferencesToImage(file, files);
    setDeleteConfirm({ file, references: refs });
  };

  const handleDeleteFolderPrompt = (folderPath: string) => {
    const clean = normalizePath(folderPath);
    const count = files.filter((f) => {
      const p = normalizePath(f.path || f.name);
      return f.name !== '.keep' && (p === clean || p.startsWith(`${clean}/`));
    }).length;
    setFolderDeleteConfirm({ folderPath: clean, fileCount: count });
  };

  const handleContextMenu = (e: React.MouseEvent, node: TreeNode) => {
    e.preventDefault();
    e.stopPropagation();
    const menuWidth = 196;
    const menuHeight = 230;
    setContextMenu({
      x: Math.max(8, Math.min(e.clientX, window.innerWidth - menuWidth - 8)),
      y: Math.max(8, Math.min(e.clientY, window.innerHeight - menuHeight - 8)),
      node,
    });
  };

  const handleTouchStart = (e: React.TouchEvent, node: TreeNode) => {
    const touch = e.touches[0];
    longPressTimerRef.current = setTimeout(() => {
      setContextMenu({
        x: Math.max(8, Math.min(touch.clientX, window.innerWidth - 204)),
        y: Math.max(8, Math.min(touch.clientY, window.innerHeight - 238)),
        node,
      });
    }, 550);
  };

  const handleTouchEnd = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handleDragStart = (e: React.DragEvent, fileId: string) => {
    e.dataTransfer.setData('text/plain', fileId);
    setDraggedFileId(fileId);
  };

  const handleDropOnFolder = (e: React.DragEvent, targetFolderPath: string) => {
    e.preventDefault();
    e.stopPropagation();
    const fileId = e.dataTransfer.getData('text/plain') || draggedFileId;
    if (fileId) {
      onMoveFile(fileId, targetFolderPath);
    }
    setDraggedFileId(null);
    setDragOverFolder(null);
  };

  const getFileIcon = (fileName: string, kindOrIsImage?: FileKind | boolean) => {
    const ext = fileName.split('.').pop()?.toLowerCase();
    const resolvedKind: FileKind =
      typeof kindOrIsImage === 'string'
        ? kindOrIsImage
        : kindOrIsImage
        ? 'image'
        : detectFileKind(fileName);
    if (resolvedKind === 'audio') {
      return <Music className="w-4 h-4 text-pink-500 shrink-0" />;
    }
    if (resolvedKind === 'video') {
      return <Film className="w-4 h-4 text-violet-500 shrink-0" />;
    }
    if (resolvedKind === 'image' || ['png', 'jpg', 'jpeg', 'webp', 'gif', 'ico'].includes(ext || '')) {
      return <FileImage className="w-4 h-4 text-emerald-500 shrink-0" />;
    }
    if (ext === 'svg') {
      return <FileCode className="w-4 h-4 text-cyan-500 shrink-0" />;
    }
    if (ext === 'html') {
      return <FileCode className="w-4 h-4 text-orange-500 shrink-0" />;
    }
    if (ext === 'css') {
      return <FileCode className="w-4 h-4 text-sky-500 shrink-0" />;
    }
    if (['js', 'jsx', 'ts', 'tsx'].includes(ext || '')) {
      return <FileCode className="w-4 h-4 text-amber-500 shrink-0" />;
    }
    if (ext === 'json') {
      return <FileCode className="w-4 h-4 text-yellow-500 shrink-0" />;
    }
    if (ext === 'md' || ext === 'markdown' || ext === 'mdx') {
      return <FileText className="w-4 h-4 text-cyan-400 shrink-0" />;
    }
    return <FileText className="w-4 h-4 text-slate-400 shrink-0" />;
  };

  const renderTreeNode = (node: TreeNode, depth: number) => {
    if (node.name === '.keep') return null;

    if (node.isFolder) {
      const isExpanded = expandedFolders.has(node.path);
      const isTarget = dragOverFolder === node.path;
      const isRenamingThisFolder =
        inlineAction?.type === 'renameFolder' && inlineAction.folderPath === node.path;

      return (
        <div key={node.path || 'root'} className="select-none" role="group">
          {node.path !== '' &&
            (isRenamingThisFolder ? (
              <div
                className="flex items-center gap-1 px-1.5 py-1 text-xs"
                style={{ paddingInlineStart: `${Math.max(depth * 12, 6)}px` }}
              >
                <Folder className="w-4 h-4 text-amber-500 shrink-0" />
                <input
                  type="text"
                  autoFocus
                  value={inlineValue}
                  onChange={(e) => setInlineValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleInlineSubmit();
                    if (e.key === 'Escape') setInlineAction(null);
                  }}
                  onBlur={handleInlineSubmit}
                  className={`pc-code-ltr flex-1 min-w-0 px-1.5 py-0.5 rounded text-xs outline-none font-mono border border-cyan-500 ${
                    isDark ? 'bg-slate-900 text-white' : 'bg-white text-slate-900'
                  }`}
                />
              </div>
            ) : (
              <div
                role="treeitem"
                tabIndex={0}
                aria-expanded={isExpanded}
                aria-label={node.name}
                className={`group min-h-[34px] flex items-center justify-between py-1 px-1.5 rounded-md cursor-pointer transition text-xs ${
                  isTarget
                    ? 'bg-sky-500/30 text-sky-900 dark:text-sky-200'
                    : isDark
                    ? 'hover:bg-slate-800/80 text-slate-300 hover:text-white'
                    : 'hover:bg-slate-200 text-slate-800 hover:text-black'
                }`}
                style={{ paddingInlineStart: `${Math.max(depth * 12, 6)}px` }}
                onClick={() => toggleFolder(node.path)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    toggleFolder(node.path);
                  } else if (e.key === 'ArrowRight' && !isExpanded) {
                    e.preventDefault();
                    toggleFolder(node.path);
                  } else if (e.key === 'ArrowLeft' && isExpanded) {
                    e.preventDefault();
                    toggleFolder(node.path);
                  }
                }}
                onContextMenu={(e) => handleContextMenu(e, node)}
                onTouchStart={(e) => handleTouchStart(e, node)}
                onTouchEnd={handleTouchEnd}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverFolder(node.path);
                }}
                onDragLeave={() => setDragOverFolder(null)}
                onDrop={(e) => handleDropOnFolder(e, node.path)}
              >
                <div className="flex items-center gap-1.5 overflow-hidden">
                  <span className="text-slate-400">
                    {isExpanded ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                  </span>
                  {isExpanded ? (
                    <FolderOpen className="w-4 h-4 text-amber-500 shrink-0" />
                  ) : (
                    <Folder className="w-4 h-4 text-amber-500 shrink-0" />
                  )}
                  <span className="font-medium truncate">{node.name}</span>
                </div>

                {/* Folder actions visible cleanly on touch and desktop hover */}
                <div className="flex items-center gap-0.5 shrink-0 opacity-75 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 transition">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      startCreateFile(node.path);
                    }}
                    className={`p-1 rounded transition ${
                      isDark ? 'hover:bg-slate-700 text-slate-300' : 'hover:bg-slate-300 text-slate-700'
                    }`}
                    title={t(language, 'newFileHere')}
                    aria-label={t(language, 'newFileHere')}
                  >
                    <FilePlus className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleContextMenu(e, node);
                    }}
                    className={`p-1 rounded transition ${
                      isDark ? 'hover:bg-slate-700 text-slate-300' : 'hover:bg-slate-300 text-slate-700'
                    }`}
                    title={node.name}
                    aria-label={`Folder options ${node.name}`}
                  >
                    <MoreVertical className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}

          {(isExpanded || node.path === '') && (
            <div>
              {inlineAction &&
                (inlineAction.type === 'newFile' || inlineAction.type === 'newFolder') &&
                inlineAction.parentFolder === node.path &&
                node.path !== '' && (
                  <div
                    className="flex items-center gap-1 px-1.5 py-1 text-xs"
                    style={{ paddingInlineStart: `${(depth + 1) * 12}px` }}
                  >
                    {inlineAction.type === 'newFolder' ? (
                      <Folder className="w-4 h-4 text-amber-500 shrink-0" />
                    ) : (
                      <FileCode className="w-4 h-4 text-cyan-500 shrink-0" />
                    )}
                    <input
                      type="text"
                      autoFocus
                      value={inlineValue}
                      onChange={(e) => setInlineValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleInlineSubmit();
                        if (e.key === 'Escape') setInlineAction(null);
                      }}
                      onBlur={handleInlineSubmit}
                      placeholder={
                        inlineAction.type === 'newFolder' ? 'folder-name' : 'filename.ext'
                      }
                      className={`pc-code-ltr flex-1 min-w-0 px-1.5 py-0.5 rounded text-xs outline-none font-mono border border-cyan-500 ${
                        isDark ? 'bg-slate-900 text-white' : 'bg-white text-slate-900'
                      }`}
                    />
                  </div>
                )}

              {node.children.map((child) => renderTreeNode(child, depth + (node.path ? 1 : 0)))}
            </div>
          )}
        </div>
      );
    }

    const file = node.file!;
    const isActive = file.id === activeFileId;
    const isEditingThis = inlineAction?.type === 'rename' && inlineAction.fileId === file.id;

    if (isEditingThis) {
      return (
        <div
          key={file.id}
          className="flex items-center gap-1 px-1.5 py-1 text-xs"
          style={{ paddingInlineStart: `${depth * 12}px` }}
        >
          {getFileIcon(node.name, file.kind)}
          <input
            type="text"
            autoFocus
            value={inlineValue}
            onChange={(e) => setInlineValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleInlineSubmit();
              if (e.key === 'Escape') setInlineAction(null);
            }}
            onBlur={handleInlineSubmit}
            className={`pc-code-ltr flex-1 min-w-0 px-1.5 py-0.5 rounded text-xs outline-none font-mono border border-cyan-500 ${
              isDark ? 'bg-slate-900 text-white' : 'bg-white text-slate-900'
            }`}
          />
        </div>
      );
    }

    return (
      <div
        key={file.id}
        role="treeitem"
        tabIndex={0}
        aria-selected={isActive}
        draggable
        onDragStart={(e) => handleDragStart(e, file.id)}
        onClick={() => onSelectFile(file.id)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelectFile(file.id);
          }
        }}
        onContextMenu={(e) => handleContextMenu(e, node)}
        onTouchStart={(e) => handleTouchStart(e, node)}
        onTouchEnd={handleTouchEnd}
        style={{ paddingInlineStart: `${Math.max(depth * 12, 8)}px` }}
        className={`group min-h-[34px] flex items-center justify-between py-1 px-1.5 rounded-md cursor-pointer transition text-xs ${
          isActive
            ? isDark
              ? 'bg-cyan-500/20 text-cyan-200 font-semibold'
              : 'bg-sky-100 text-sky-950 font-semibold'
            : isDark
            ? 'hover:bg-slate-800/80 text-slate-300 hover:text-white'
            : 'hover:bg-slate-200 text-slate-800 hover:text-black'
        }`}
      >
        <div className="flex items-center gap-1.5 overflow-hidden">
          {getFileIcon(node.name, file.kind)}
          <span className="pc-code-ltr font-mono truncate">{node.name}</span>
        </div>

        <div className="flex items-center gap-1 shrink-0 opacity-75 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 transition">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleContextMenu(e, node);
            }}
            className={`p-1 rounded transition ${
              isDark ? 'hover:bg-slate-700 text-slate-300' : 'hover:bg-slate-300 text-slate-700'
            }`}
            title={node.name}
            aria-label={`File options ${node.name}`}
          >
            <MoreVertical className="w-3 h-3" />
          </button>
        </div>
      </div>
    );
  };

  if (!isOpen) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-30 bg-black/60 backdrop-blur-xs md:hidden"
        onClick={onClose}
      />

      <aside
        style={{ width: `${width}px` }}
        className={`fixed md:relative top-0 bottom-0 start-0 z-40 md:z-20 h-full flex flex-col border-e shrink-0 transition-all shadow-xl md:shadow-none ${
          isDark
            ? 'bg-slate-900 border-slate-800 text-slate-100'
            : 'bg-slate-50 border-slate-200 text-slate-900'
        }`}
      >
        {/* Top Segmented Explorer / Learn Switcher */}
        <div
          className={`flex items-center justify-between p-1.5 border-b shrink-0 gap-1 ${
            isDark ? 'border-slate-800 bg-slate-950/70' : 'border-slate-200 bg-slate-100'
          }`}
        >
          <div className="flex-1 grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => onChangeTab('explorer')}
              className={`min-h-[32px] px-2 py-1 rounded-md text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                activeTab === 'explorer'
                  ? isDark
                    ? 'bg-slate-800 text-cyan-300 shadow-xs'
                    : 'bg-white text-sky-700 shadow-xs'
                  : isDark
                  ? 'text-slate-400 hover:text-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Files className="w-3.5 h-3.5" />
              <span>{t(language, 'explorerTab')}</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeTab('learn')}
              className={`min-h-[32px] px-2 py-1 rounded-md text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                activeTab === 'learn'
                  ? isDark
                    ? 'bg-slate-800 text-amber-300 shadow-xs'
                    : 'bg-white text-amber-700 shadow-xs'
                  : isDark
                  ? 'text-slate-400 hover:text-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <GraduationCap className="w-3.5 h-3.5" />
              <span>{t(language, 'learnTab')}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className={`md:hidden p-1.5 rounded-lg transition ${
              isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-black'
            }`}
            title={t(language, 'close')}
            aria-label={t(language, 'close')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {activeTab === 'learn' ? (
          <LearnPanel
            activeExercise={learnActiveExercise}
            progress={learnProgress}
            checkResults={learnCheckResults}
            checkErrors={learnCheckErrors}
            timedOut={learnTimedOut}
            justCompleted={learnJustCompleted}
            isChecking={learnIsChecking}
            onSelectExercise={onLearnSelectExercise}
            onExitExercise={onLearnExitExercise}
            onCheckSolution={onLearnCheckSolution}
            onResetExercise={onLearnResetExercise}
            onNextExercise={onLearnNextExercise}
            language={language}
            isDark={isDark}
          />
        ) : (
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* Project Switcher Bar */}
            <div
              className={`relative p-2 border-b ${
                isDark ? 'border-slate-800/80 bg-slate-950/40' : 'border-slate-200 bg-slate-100/70'
              }`}
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsProjectDropdownOpen(!isProjectDropdownOpen);
                }}
                className={`w-full min-h-[36px] flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-start transition ${
                  isDark
                    ? 'bg-slate-800/80 hover:bg-slate-800 border-slate-700/80 text-slate-200'
                    : 'bg-white hover:bg-slate-50 border-slate-300 text-slate-900 shadow-2xs'
                }`}
              >
                <div className="flex items-center gap-2 overflow-hidden">
                  <div className="w-2 h-2 rounded-full bg-cyan-500 shrink-0" />
                  <span className="text-xs font-bold truncate">{activeProject.name}</span>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>

              {isProjectDropdownOpen && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className={`absolute start-2 end-2 top-12 z-50 border rounded-xl shadow-2xl p-1.5 space-y-1 ${
                    isDark
                      ? 'bg-slate-900 border-slate-700 text-slate-200'
                      : 'bg-white border-slate-200 text-slate-900'
                  }`}
                >
                  <div className="px-2 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    {t(language, 'switchProject')}
                  </div>

                  <div className="max-h-44 overflow-y-auto space-y-0.5">
                    {projects.map((proj) => (
                      <div
                        key={proj.id}
                        onClick={() => {
                          onSelectProject(proj.id);
                          setIsProjectDropdownOpen(false);
                        }}
                        className={`flex items-center justify-between px-2 py-1.5 rounded-md text-xs cursor-pointer ${
                          proj.id === activeProject.id
                            ? isDark
                              ? 'bg-cyan-500/20 text-cyan-300 font-semibold'
                              : 'bg-sky-100 text-sky-900 font-semibold'
                            : isDark
                            ? 'hover:bg-slate-800 text-slate-300'
                            : 'hover:bg-slate-100 text-slate-800'
                        }`}
                      >
                        <span className="truncate">{proj.name}</span>
                        {proj.id === activeProject.id && (
                          <Check className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                        )}
                      </div>
                    ))}
                  </div>

                  <div className={`border-t pt-1 space-y-0.5 ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                    <button
                      type="button"
                      onClick={() => {
                        setIsProjectDropdownOpen(false);
                        setProjectActionModal({ type: 'create' });
                        setModalInputValue('');
                        setCreateInDeviceFolder(Boolean(workspaceRootName) || fsSupported);
                      }}
                      className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-xs font-medium ${
                        isDark ? 'text-cyan-300 hover:bg-slate-800' : 'text-sky-700 hover:bg-slate-100'
                      }`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{t(language, 'newProject')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsProjectDropdownOpen(false);
                        setProjectActionModal({
                          type: 'rename',
                          projectId: activeProject.id,
                          initialValue: activeProject.name,
                        });
                        setModalInputValue(activeProject.name);
                      }}
                      className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-xs ${
                        isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span>{t(language, 'renameProject')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsProjectDropdownOpen(false);
                        onDuplicateProject(activeProject.id);
                      }}
                      className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-xs ${
                        isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>{t(language, 'duplicateProject')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsProjectDropdownOpen(false);
                        onExportProjectZip();
                      }}
                      className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-xs ${
                        isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{t(language, 'exportZip')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsProjectDropdownOpen(false);
                        onRequestResetStarter();
                      }}
                      className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-xs ${
                        isDark ? 'text-amber-300 hover:bg-slate-800' : 'text-amber-700 hover:bg-amber-50'
                      }`}
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{t(language, 'resetStarterFiles')}</span>
                    </button>
                    {projects.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsProjectDropdownOpen(false);
                          setProjectActionModal({
                            type: 'delete',
                            projectId: activeProject.id,
                          });
                        }}
                        className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-xs text-rose-500 hover:bg-rose-500/15"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{t(language, 'deleteProject')}</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* 2-Way Device Folder Sync Strip */}
            {fsSupported && (
              <div
                className={`px-2 py-1.5 border-b text-[11px] flex items-center justify-between gap-1 shrink-0 ${
                  isDark ? 'border-slate-800 bg-slate-900/70' : 'border-slate-200 bg-white'
                }`}
              >
                {linkedFolderName ? (
                  <>
                    <div className="flex items-center gap-1.5 min-w-0 text-emerald-500 font-semibold">
                      <HardDrive className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate" title={linkedFolderName}>
                        {linkedFolderName}
                      </span>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={onPullFromLocalFolder}
                        title={t(language, 'syncFromDisk')}
                        className={`p-1 rounded transition ${
                          isDark ? 'hover:bg-slate-800 text-slate-300' : 'hover:bg-slate-200 text-slate-700'
                        }`}
                      >
                        <RefreshCw className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={onPushToLocalFolder}
                        title={t(language, 'syncToDisk')}
                        className={`p-1 rounded transition ${
                          isDark ? 'hover:bg-slate-800 text-slate-300' : 'hover:bg-slate-200 text-slate-700'
                        }`}
                      >
                        <Download className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={onUnlinkLocalFolder}
                        title={t(language, 'unlinkFolder')}
                        className={`p-1 rounded transition ${
                          isDark ? 'hover:bg-slate-800 text-rose-400' : 'hover:bg-rose-50 text-rose-600'
                        }`}
                      >
                        <Unlink className="w-3 h-3" />
                      </button>
                    </div>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={onOpenLocalFolder}
                    className={`w-full min-h-[30px] px-2 py-1 rounded-md border text-[11px] font-medium flex items-center justify-center gap-1.5 transition ${
                      isDark
                        ? 'bg-slate-800/70 border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white'
                        : 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <HardDrive className="w-3 h-3 text-indigo-400 shrink-0" />
                    <span className="truncate">{t(language, 'openDeviceFolder')}</span>
                  </button>
                )}
              </div>
            )}

            {/* Explorer Actions Toolbar */}
            <div
              className={`h-9 px-2 flex items-center justify-between border-b text-xs shrink-0 ${
                isDark ? 'border-slate-800/80 bg-slate-900/40' : 'border-slate-200 bg-slate-100/60'
              }`}
            >
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                {t(language, 'explorerTab')}
              </span>

              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => startCreateFile()}
                  className={`p-1.5 rounded transition ${
                    isDark ? 'hover:bg-slate-800 text-slate-300 hover:text-white' : 'hover:bg-slate-200 text-slate-700'
                  }`}
                  title={t(language, 'newFile')}
                  aria-label={t(language, 'newFile')}
                >
                  <FilePlus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => startCreateFolder()}
                  className={`p-1.5 rounded transition ${
                    isDark ? 'hover:bg-slate-800 text-slate-300 hover:text-white' : 'hover:bg-slate-200 text-slate-700'
                  }`}
                  title={t(language, 'newFolder')}
                  aria-label={t(language, 'newFolder')}
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    targetUploadFolderRef.current = '';
                    fileInputRef.current?.click();
                  }}
                  className={`p-1.5 rounded transition ${
                    isDark ? 'hover:bg-slate-800 text-slate-300 hover:text-white' : 'hover:bg-slate-200 text-slate-700'
                  }`}
                  title={t(language, 'uploadFiles')}
                  aria-label={t(language, 'uploadFiles')}
                >
                  <Upload className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={collapseAllFolders}
                  className={`p-1.5 rounded transition ${
                    isDark ? 'hover:bg-slate-800 text-slate-300 hover:text-white' : 'hover:bg-slate-200 text-slate-700'
                  }`}
                  title={t(language, 'collapseAll')}
                  aria-label={t(language, 'collapseAll')}
                >
                  <ChevronsUpDown className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Tree Container */}
            <div
              role="tree"
              aria-label={t(language, 'explorerTab')}
              className="flex-1 overflow-y-auto p-1.5 space-y-0.5"
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverFolder('');
              }}
              onDrop={(e) => handleDropOnFolder(e, '')}
            >
              {inlineAction &&
                (inlineAction.type === 'newFile' || inlineAction.type === 'newFolder') &&
                inlineAction.parentFolder === '' && (
                  <div className="flex items-center gap-1 px-1.5 py-1 text-xs">
                    {inlineAction.type === 'newFolder' ? (
                      <Folder className="w-4 h-4 text-amber-500 shrink-0" />
                    ) : (
                      <FileCode className="w-4 h-4 text-cyan-500 shrink-0" />
                    )}
                    <input
                      type="text"
                      autoFocus
                      value={inlineValue}
                      onChange={(e) => setInlineValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleInlineSubmit();
                        if (e.key === 'Escape') setInlineAction(null);
                      }}
                      onBlur={handleInlineSubmit}
                      placeholder={
                        inlineAction.type === 'newFolder' ? 'folder-name' : 'filename.ext'
                      }
                      className={`pc-code-ltr flex-1 min-w-0 px-1.5 py-0.5 rounded text-xs outline-none font-mono border border-cyan-500 ${
                        isDark ? 'bg-slate-900 text-white' : 'bg-white text-slate-900'
                      }`}
                    />
                  </div>
                )}

              {fileTree.children.map((child) => renderTreeNode(child, 0))}

              {files.filter((f) => f.name !== '.keep').length === 0 && !inlineAction && (
                <div className="p-4 text-center text-xs text-slate-500 space-y-2">
                  <p>{t(language, 'noFilesOpen')}</p>
                  <div className="flex flex-col gap-1.5">
                    <button
                      type="button"
                      onClick={() => startCreateFile()}
                      className="px-3 py-1.5 rounded-lg bg-sky-600 text-white font-semibold hover:bg-sky-500 transition"
                    >
                      {t(language, 'newFile')}
                    </button>
                    <button
                      type="button"
                      onClick={onRequestResetStarter}
                      className={`px-3 py-1.5 rounded-lg border font-medium transition ${
                        isDark ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-slate-300 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {t(language, 'restoreStarterFilesBtn')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Resize Handle */}
        <div
          onMouseDown={handleResizeStart}
          onTouchStart={handleResizeStart}
          className="hidden md:block absolute end-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-cyan-500/50 active:bg-cyan-500 transition-colors z-30"
          title="Drag to resize sidebar"
        />
      </aside>

      <input
        type="file"
        ref={fileInputRef}
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onUploadFiles(e.target.files, targetUploadFolderRef.current);
            e.target.value = '';
          }
        }}
      />

      {/* Right-Click / Touch Context Menu */}
      {contextMenu && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }}
          className={`fixed z-50 border rounded-xl shadow-2xl p-1 text-xs w-48 ${
            isDark
              ? 'bg-slate-900 border-slate-700 text-slate-200'
              : 'bg-white border-slate-200 text-slate-900'
          }`}
        >
          {contextMenu.node.isFolder ? (
            <>
              <button
                type="button"
                onClick={() => {
                  startCreateFile(contextMenu.node.path);
                  setContextMenu(null);
                }}
                className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg transition ${
                  isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                }`}
              >
                <FilePlus className="w-3.5 h-3.5 text-cyan-500" />
                <span>{t(language, 'newFileHere')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  startCreateFolder(contextMenu.node.path);
                  setContextMenu(null);
                }}
                className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg transition ${
                  isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                }`}
              >
                <FolderPlus className="w-3.5 h-3.5 text-amber-500" />
                <span>{t(language, 'newSubfolder')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  targetUploadFolderRef.current = contextMenu.node.path;
                  fileInputRef.current?.click();
                  setContextMenu(null);
                }}
                className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg transition ${
                  isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                }`}
              >
                <Upload className="w-3.5 h-3.5 text-emerald-500" />
                <span>{t(language, 'uploadToFolder')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  startRename(contextMenu.node);
                  setContextMenu(null);
                }}
                className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg transition ${
                  isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                }`}
              >
                <Edit2 className="w-3.5 h-3.5 text-sky-500" />
                <span>{t(language, 'renameFolder')}</span>
              </button>
              <div className={`my-1 border-t ${isDark ? 'border-slate-800' : 'border-slate-200'}`} />
              <button
                type="button"
                onClick={() => {
                  handleDeleteFolderPrompt(contextMenu.node.path);
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-rose-500 hover:bg-rose-500/15 transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{t(language, 'deleteFolder')}</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  startRename(contextMenu.node);
                  setContextMenu(null);
                }}
                className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg transition ${
                  isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                }`}
              >
                <Edit2 className="w-3.5 h-3.5 text-sky-500" />
                <span>{t(language, 'rename')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (contextMenu.node.file) onDuplicateFile(contextMenu.node.file.id);
                  setContextMenu(null);
                }}
                className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg transition ${
                  isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                }`}
              >
                <Copy className="w-3.5 h-3.5 text-indigo-500" />
                <span>{t(language, 'duplicate')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (contextMenu.node.file) handleDeleteWithConfirm(contextMenu.node.file);
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-rose-500 hover:bg-rose-500/15 transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{t(language, 'delete')}</span>
              </button>
            </>
          )}
        </div>
      )}

      {/* Delete File Confirmation Modal */}
      {deleteConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
        >
          <div
            className={`border rounded-2xl shadow-2xl max-w-md w-full overflow-hidden ${
              isDark ? 'bg-slate-900 border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            <div
              className={`p-4 border-b flex items-center justify-between ${
                isDark ? 'border-slate-800' : 'border-slate-200'
              }`}
            >
              <div className="flex items-center gap-2 text-rose-500 font-semibold text-sm">
                <AlertTriangle className="w-4 h-4" />
                <span>{t(language, 'deleteFileTitle')}</span>
              </div>
              <button
                type="button"
                onClick={() => setDeleteConfirm(null)}
                className="p-1 rounded-lg opacity-70 hover:opacity-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <p className="text-sm">
                {language === 'ar' ? 'هل تريد حذف الملف' : 'Are you sure you want to delete'}{' '}
                <strong className="pc-code-ltr font-mono">
                  {deleteConfirm.file.path || deleteConfirm.file.name}
                </strong>
                ?
              </p>

              {deleteConfirm.references.length > 0 && (
                <div
                  className={`border rounded-lg p-3 text-xs space-y-1.5 ${
                    isDark
                      ? 'bg-amber-950/40 border-amber-600/40 text-amber-200'
                      : 'bg-amber-50 border-amber-300 text-amber-900'
                  }`}
                >
                  <div className="font-semibold">
                    Referenced in {deleteConfirm.references.length} file(s):
                  </div>
                  <ul className="list-disc list-inside font-mono text-[11px] max-h-28 overflow-y-auto">
                    {deleteConfirm.references.map((refPath, idx) => (
                      <li key={idx}>{refPath}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div
              className={`p-3 border-t flex items-center justify-end gap-2 ${
                isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <button
                type="button"
                onClick={() => setDeleteConfirm(null)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                  isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200'
                }`}
              >
                {t(language, 'cancel')}
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteFile(deleteConfirm.file.id);
                  setDeleteConfirm(null);
                }}
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white shadow transition"
              >
                {t(language, 'delete')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Folder Confirmation Modal */}
      {folderDeleteConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
        >
          <div
            className={`border rounded-2xl shadow-2xl max-w-md w-full overflow-hidden ${
              isDark ? 'bg-slate-900 border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            <div
              className={`p-4 border-b flex items-center justify-between ${
                isDark ? 'border-slate-800' : 'border-slate-200'
              }`}
            >
              <div className="flex items-center gap-2 text-rose-500 font-semibold text-sm">
                <AlertTriangle className="w-4 h-4" />
                <span>{t(language, 'deleteFolderTitle')}</span>
              </div>
              <button
                type="button"
                onClick={() => setFolderDeleteConfirm(null)}
                className="p-1 rounded-lg opacity-70 hover:opacity-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-2 text-xs">
              <p className="text-sm">{t(language, 'deleteFolderBody')}</p>
              <div
                className={`pc-code-ltr p-2.5 rounded-lg border font-mono ${
                  isDark ? 'bg-slate-950 border-slate-800 text-amber-300' : 'bg-slate-100 border-slate-300 text-slate-900'
                }`}
              >
                {folderDeleteConfirm.folderPath}/ ({folderDeleteConfirm.fileCount}{' '}
                {language === 'ar' ? 'ملف' : 'file(s)'})
              </div>
            </div>

            <div
              className={`p-3 border-t flex items-center justify-end gap-2 ${
                isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <button
                type="button"
                onClick={() => setFolderDeleteConfirm(null)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                  isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200'
                }`}
              >
                {t(language, 'cancel')}
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteFolder(folderDeleteConfirm.folderPath);
                  setFolderDeleteConfirm(null);
                }}
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white shadow transition"
              >
                {t(language, 'deleteFolder')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Project Action Modal */}
      {projectActionModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
        >
          <div
            className={`border rounded-2xl shadow-2xl max-w-sm w-full overflow-hidden ${
              isDark ? 'bg-slate-900 border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            <div
              className={`p-4 border-b flex items-center justify-between ${
                isDark ? 'border-slate-800' : 'border-slate-200'
              }`}
            >
              <h3 className="font-semibold text-sm">
                {projectActionModal.type === 'create'
                  ? t(language, 'newProject')
                  : projectActionModal.type === 'rename'
                  ? t(language, 'renameProject')
                  : t(language, 'deleteProject')}
              </h3>
              <button
                type="button"
                onClick={() => setProjectActionModal(null)}
                className="p-1 rounded-lg opacity-70 hover:opacity-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              {projectActionModal.type === 'delete' ? (
                <p className="text-xs opacity-80 leading-relaxed">
                  {language === 'ar'
                    ? 'هل أنت متأكد من حذف هذا المشروع وجميع ملفاته؟ لا يمكن التراجع عن هذه الخطوة.'
                    : 'Are you sure you want to delete this project and all its files? This action cannot be undone.'}
                </p>
              ) : (
                <>
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-semibold opacity-70 uppercase tracking-wider">
                      {language === 'ar' ? 'اسم المشروع' : 'Project Name'}
                    </label>
                    <input
                      type="text"
                      autoFocus
                      value={modalInputValue}
                      onChange={(e) => setModalInputValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          if (projectActionModal.type === 'create') {
                            onCreateProject(modalInputValue, {
                              createDeviceFolder: fsSupported && createInDeviceFolder,
                            });
                          } else if (projectActionModal.type === 'rename' && projectActionModal.projectId) {
                            onRenameProject(projectActionModal.projectId, modalInputValue);
                          }
                          setProjectActionModal(null);
                        }
                      }}
                      placeholder="My Portfolio"
                      className={`w-full px-3 py-2 border rounded-lg text-sm outline-none focus:border-cyan-500 ${
                        isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                      }`}
                    />
                  </div>

                  {projectActionModal.type === 'create' && fsSupported && (
                    <div
                      className={`rounded-xl border p-2.5 space-y-2 text-xs ${
                        isDark
                          ? 'bg-slate-950/70 border-slate-800 text-slate-200'
                          : 'bg-slate-50 border-slate-200 text-slate-800'
                      }`}
                    >
                      <label className="flex items-start gap-2 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={createInDeviceFolder}
                          onChange={(e) => setCreateInDeviceFolder(e.target.checked)}
                          className="mt-0.5 rounded border-slate-500 text-cyan-500 focus:ring-cyan-500"
                        />
                        <div className="space-y-0.5 min-w-0">
                          <div className="font-semibold flex items-center gap-1.5">
                            <HardDrive className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                            <span>{t(language, 'createDeviceFolderOption')}</span>
                          </div>
                          <p className="text-[11px] opacity-75 leading-snug">
                            {t(language, 'createDeviceFolderDesc')}
                          </p>
                        </div>
                      </label>

                      {createInDeviceFolder && (
                        <div
                          className={`pt-2 border-t flex items-center justify-between gap-2 text-[11px] ${
                            isDark ? 'border-slate-800' : 'border-slate-200'
                          }`}
                        >
                          <div className="min-w-0 space-y-0.5">
                            {workspaceRootName ? (
                              <>
                                <div className="opacity-70">
                                  {t(language, 'workspaceRootFolder')}:{' '}
                                  <strong className="text-emerald-500 font-mono" dir="ltr">
                                    {workspaceRootName}
                                  </strong>
                                </div>
                                <div className="font-mono text-[10px] text-cyan-500 truncate" dir="ltr">
                                  {t(language, 'willCreateFolderIn')} {workspaceRootName}/
                                  {sanitizeFolderName(modalInputValue || 'New Project')}
                                </div>
                              </>
                            ) : (
                              <span className="opacity-75">
                                {t(language, 'folderPickerPromptOnSave')}
                              </span>
                            )}
                          </div>

                          {onSelectWorkspaceRoot && (
                            <button
                              type="button"
                              onClick={() => {
                                onSelectWorkspaceRoot();
                              }}
                              className={`px-2 py-1 rounded-md font-semibold shrink-0 border transition ${
                                isDark
                                  ? 'bg-slate-800 border-slate-700 text-cyan-300 hover:bg-slate-700'
                                  : 'bg-white border-slate-300 text-sky-700 hover:bg-slate-100'
                              }`}
                            >
                              {workspaceRootName
                                ? t(language, 'changeBaseFolder')
                                : t(language, 'chooseBaseFolder')}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>

            <div
              className={`p-3 border-t flex items-center justify-end gap-2 ${
                isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <button
                type="button"
                onClick={() => setProjectActionModal(null)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                  isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200'
                }`}
              >
                {t(language, 'cancel')}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (projectActionModal.type === 'create') {
                    onCreateProject(modalInputValue, {
                      createDeviceFolder: fsSupported && createInDeviceFolder,
                    });
                  } else if (projectActionModal.type === 'rename' && projectActionModal.projectId) {
                    onRenameProject(projectActionModal.projectId, modalInputValue);
                  } else if (projectActionModal.type === 'delete' && projectActionModal.projectId) {
                    onDeleteProject(projectActionModal.projectId);
                  }
                  setProjectActionModal(null);
                }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold shadow transition ${
                  projectActionModal.type === 'delete'
                    ? 'bg-rose-600 hover:bg-rose-500 text-white'
                    : 'bg-sky-600 hover:bg-sky-500 text-white font-bold'
                }`}
              >
                {projectActionModal.type === 'delete' ? t(language, 'delete') : t(language, 'save')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
