"use client";

import React, { useState } from "react";
import {
  Check,
  Edit3,
  Folder,
  FolderPlus,
  Loader2,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { ScannedProject } from "@/types/reel";

interface FolderManagerModalProps {
  open: boolean;
  onClose: () => void;
  mediaRoot: string;
  projects: ScannedProject[];
  selectedProjectId: string;
  onSelectProject: (projectId: string) => void;
  onRefreshProjects: () => Promise<void>;
  onRefreshActiveProject: (projectId: string) => Promise<void>;
}

export function FolderManagerModal({
  open,
  onClose,
  mediaRoot,
  projects,
  selectedProjectId,
  onSelectProject,
  onRefreshProjects,
  onRefreshActiveProject,
}: FolderManagerModalProps) {
  const [rootInput, setRootInput] = useState(mediaRoot);
  const [savingRoot, setSavingRoot] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [newFolderName, setNewFolderName] = useState("");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  React.useEffect(() => {
    setRootInput(mediaRoot);
  }, [mediaRoot]);

  if (!open) return null;

  const handleSaveRoot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rootInput.trim()) return;
    setSavingRoot(true);
    setError(null);
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mediaRoot: rootInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal mengubah folder sumber");
      onSelectProject(data.detectedProjectId || "");
      await onRefreshProjects();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengubah path");
    } finally {
      setSavingRoot(false);
    }
  };

  const filteredProjects = projects.filter((p) =>
    p.projectId.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  const activeProject = projects.find((p) => p.projectId === selectedProjectId);

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId: newFolderName }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal membuat folder");
      setNewFolderName("");
      await onRefreshProjects();
      if (data.project?.projectId) {
        onSelectProject(data.project.projectId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error creating folder");
    } finally {
      setBusy(false);
    }
  };

  const handleRename = async (oldId: string) => {
    if (!renameValue.trim() || renameValue.trim() === oldId) {
      setRenamingId(null);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(oldId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newProjectId: renameValue }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal rename folder");
      setRenamingId(null);
      await onRefreshProjects();
      if (selectedProjectId === oldId && data.projectId) {
        onSelectProject(data.projectId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error renaming folder");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteFolder = async (projectId: string) => {
    if (
      !window.confirm(
        `Hapus folder "${projectId}" beserta semua file di dalamnya?`
      )
    ) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menghapus folder");
      await onRefreshProjects();
      if (selectedProjectId === projectId) {
        const remaining = projects.filter((p) => p.projectId !== projectId);
        onSelectProject(remaining[0]?.projectId || "");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error deleting folder");
    } finally {
      setBusy(false);
    }
  };

  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !selectedProjectId) return;
    setUploading(true);
    setError(null);
    try {
      const formData = new FormData();
      Array.from(files).forEach((f) => formData.append("files", f));
      const res = await fetch(
        `/api/projects/${encodeURIComponent(selectedProjectId)}/files`,
        {
          method: "POST",
          body: formData,
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal upload file");
      await onRefreshProjects();
      await onRefreshActiveProject(selectedProjectId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload gagal");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleDeleteFile = async (fileName: string) => {
    if (!selectedProjectId) return;
    if (!window.confirm(`Hapus file "${fileName}" dari folder ini?`)) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/projects/${encodeURIComponent(selectedProjectId)}/files`,
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fileName }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menghapus file");
      await onRefreshProjects();
      await onRefreshActiveProject(selectedProjectId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal hapus file");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-4xl bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-zinc-800 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold">Kelola Folder & Media (CRUD)</h2>
            <p className="text-xs text-zinc-400">
              Atur lokasi folder lokal (misal <code>D:/reel/bahan</code>), buat/cari/rename folder, & upload file
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-zinc-800 text-zinc-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Media Root Path Bar */}
        <form
          onSubmit={handleSaveRoot}
          className="px-5 py-3 bg-zinc-950/70 border-b border-zinc-800 flex items-center gap-2.5 flex-wrap"
        >
          <span className="text-xs font-semibold text-zinc-300 shrink-0">
            Folder Sumber Asset:
          </span>
          <input
            type="text"
            value={rootInput}
            onChange={(e) => setRootInput(e.target.value)}
            placeholder="Contoh: D:/reel/bahan"
            className="flex-1 min-w-[240px] bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-1.5 text-xs font-mono text-blue-300 focus:outline-none focus:border-blue-500"
          />
          <button
            type="submit"
            disabled={savingRoot}
            className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white disabled:opacity-50"
          >
            {savingRoot ? "Menyimpan..." : "Terapkan Path"}
          </button>
        </form>

        {error && (
          <div className="bg-red-950/70 border-b border-red-800 px-5 py-2 text-xs text-red-200 flex justify-between">
            <span>{error}</span>
            <button onClick={() => setError(null)} className="underline">
              Tutup
            </button>
          </div>
        )}

        <div className="flex-1 grid grid-cols-1 md:grid-cols-12 overflow-hidden">
          {/* Left: Folder List & Create */}
          <div className="md:col-span-5 border-r border-zinc-800 p-4 flex flex-col gap-3 overflow-y-auto">
            <form onSubmit={handleCreateFolder} className="flex gap-2">
              <input
                type="text"
                placeholder="Nama folder baru (misal: wisuda-2026)"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                className="flex-1 bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:border-blue-500"
              />
              <button
                type="submit"
                disabled={busy || !newFolderName.trim()}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white disabled:opacity-50"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                Buat
              </button>
            </form>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Cari folder..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-lg pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:border-zinc-600"
              />
            </div>

            <div className="space-y-1.5 flex-1 overflow-y-auto">
              {filteredProjects.length === 0 ? (
                <p className="text-xs text-zinc-500 text-center py-6">
                  Folder tidak ditemukan.
                </p>
              ) : (
                filteredProjects.map((p) => {
                  const isSelected = p.projectId === selectedProjectId;
                  const isRenaming = renamingId === p.projectId;
                  return (
                    <div
                      key={p.projectId}
                      className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 transition ${
                        isSelected
                          ? "bg-blue-950/40 border-blue-500/60"
                          : "bg-zinc-950/60 border-zinc-800 hover:border-zinc-700"
                      }`}
                    >
                      {isRenaming ? (
                        <div className="flex items-center gap-1.5 flex-1">
                          <input
                            type="text"
                            value={renameValue}
                            onChange={(e) => setRenameValue(e.target.value)}
                            className="flex-1 bg-zinc-900 border border-blue-500 rounded px-2 py-1 text-xs"
                            autoFocus
                          />
                          <button
                            onClick={() => handleRename(p.projectId)}
                            className="p-1 text-emerald-400 hover:bg-zinc-800 rounded"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => setRenamingId(null)}
                            className="p-1 text-zinc-400 hover:bg-zinc-800 rounded"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            onClick={() => onSelectProject(p.projectId)}
                            className="flex items-center gap-2.5 text-left flex-1 min-w-0"
                          >
                            <Folder
                              className={`w-4 h-4 shrink-0 ${
                                isSelected ? "text-blue-400" : "text-zinc-400"
                              }`}
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-semibold truncate">
                                {p.projectId}
                              </div>
                              <div className="text-[10px] text-zinc-400">
                                {p.videoCount} video · {p.audios.length} audio ·{" "}
                                {p.images.length} logo
                              </div>
                            </div>
                          </button>
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => {
                                setRenamingId(p.projectId);
                                setRenameValue(p.projectId);
                              }}
                              className="p-1.5 rounded hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200"
                              title="Rename folder"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleDeleteFolder(p.projectId)}
                              className="p-1.5 rounded hover:bg-red-950 text-zinc-400 hover:text-red-400"
                              title="Hapus folder"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right: Files in Selected Folder & Upload */}
          <div className="md:col-span-7 p-4 flex flex-col gap-3 overflow-y-auto">
            {activeProject ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold">
                      Isi Folder:{" "}
                      <span className="text-blue-400">{activeProject.projectId}</span>
                    </h3>
                    <p className="text-[11px] text-zinc-400">
                      Upload video (.mp4/.mov), musik (.mp3/.wav), atau logo (.png/.jpg)
                    </p>
                  </div>
                  <label className="cursor-pointer flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition">
                    {uploading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    {uploading ? "Mengupload..." : "Upload File"}
                    <input
                      type="file"
                      multiple
                      accept="video/*,audio/*,image/*"
                      onChange={handleUploadFiles}
                      className="hidden"
                      disabled={uploading}
                    />
                  </label>
                </div>

                <div className="space-y-2 flex-1 overflow-y-auto">
                  {activeProject.videos.length === 0 &&
                  activeProject.audios.length === 0 &&
                  activeProject.images.length === 0 ? (
                    <div className="text-center py-12 border border-dashed border-zinc-800 rounded-xl text-xs text-zinc-500">
                      Folder ini masih kosong. Klik <strong>Upload File</strong> di atas atau
                      copy file ke <code>public/video/{activeProject.projectId}/</code>.
                    </div>
                  ) : (
                    <>
                      {activeProject.videos.map((v) => (
                        <div
                          key={v.fileName}
                          className="flex items-center justify-between bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <span className="px-1.5 py-0.5 rounded bg-blue-950 text-blue-300 text-[10px] mr-2">
                              VIDEO
                            </span>
                            <span className="truncate">{v.fileName}</span>
                          </div>
                          <button
                            onClick={() => handleDeleteFile(v.fileName)}
                            className="p-1 text-zinc-400 hover:text-red-400"
                            title="Hapus file"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}

                      {activeProject.audios.map((a) => (
                        <div
                          key={a.fileName}
                          className="flex items-center justify-between bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <span className="px-1.5 py-0.5 rounded bg-purple-950 text-purple-300 text-[10px] mr-2">
                              AUDIO
                            </span>
                            <span className="truncate">{a.fileName}</span>
                          </div>
                          <button
                            onClick={() => handleDeleteFile(a.fileName)}
                            className="p-1 text-zinc-400 hover:text-red-400"
                            title="Hapus file"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}

                      {activeProject.images.map((img) => (
                        <div
                          key={img.fileName}
                          className="flex items-center justify-between bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <span className="px-1.5 py-0.5 rounded bg-amber-950 text-amber-300 text-[10px] mr-2">
                              LOGO
                            </span>
                            <span className="truncate">{img.fileName}</span>
                          </div>
                          <button
                            onClick={() => handleDeleteFile(img.fileName)}
                            className="p-1 text-zinc-400 hover:text-red-400"
                            title="Hapus file"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </>
                  )}
                </div>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-xs text-zinc-500">
                Pilih atau buat folder terlebih dahulu.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

