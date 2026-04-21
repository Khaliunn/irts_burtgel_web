"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Users,
  Plus,
  Trash2,
  BookOpen,
  Edit2,
  ImagePlus,
  Loader2,
  ScanFace,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { StudentCameraCapture } from "@/components/student-camera-capture";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";

import {
  getClasses,
  addClass,
  updateClass,
  deleteClass,
  getStudentsByClass,
  addStudent,
  deleteStudent,
  addPhotoKeyToStudent,
  renameStudent,
  type ClassInfo,
  type Student,
} from "@/lib/storage";
import { savePhoto, getPhotoURL } from "@/lib/db";
import {
  checkFaceCoreHealth,
  registerFaceForStudent,
  deleteFaceIdentity,
} from "@/lib/face-recognition";

export default function StudentsPage() {
  const { user } = useAuth();
  const [classes, setClasses] = useState<ClassInfo[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>("");
  const [students, setStudents] = useState<Student[]>([]);
  const [newClassName, setNewClassName] = useState("");
  const [editingClass, setEditingClass] = useState<ClassInfo | null>(null);
  const [editClassName, setEditClassName] = useState("");

  // New student form
  const [newStudentName, setNewStudentName] = useState("");
  // Multi-angle capture: 4 blob авна
  const [capturedBlobs, setCapturedBlobs] = useState<Blob[]>([]);
  const [showCapture, setShowCapture] = useState(false);
  const [addStudentOpen, setAddStudentOpen] = useState(false);

  const [processing, setProcessing] = useState(false);

  // Student photos
  const [studentPhotos, setStudentPhotos] = useState<Record<string, string>>(
    {}
  );

  // Additional photo for fine-tuning
  const [fineTuneStudentId, setFineTuneStudentId] = useState<string | null>(
    null
  );

  // Rename a student
  const [renameStudentId, setRenameStudentId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [renameSaving, setRenameSaving] = useState(false);

  const refreshClasses = useCallback(async () => {
    const allClasses = await getClasses();
    setClasses(allClasses);
    if (user?.role === "teacher" && user.classId) {
      setSelectedClassId(user.classId);
      return;
    }
    if (!selectedClassId && allClasses.length > 0) setSelectedClassId(allClasses[0].id);
  }, [selectedClassId]);

  const refreshStudents = useCallback(async () => {
    if (!selectedClassId) {
      setStudents([]);
      return;
    }
    const list = await getStudentsByClass(selectedClassId);
    setStudents(list);

    // Load photos
    const photos: Record<string, string> = {};
    for (const s of list) {
      if (s.photoKeys.length > 0) {
        // photoKeys are now URLs
        const url = await getPhotoURL(s.photoKeys[0]);
        if (url) {
          photos[s.id] = url;
        }
      }
    }
    setStudentPhotos(prev => ({ ...prev, ...photos }));
  }, [selectedClassId]);

  useEffect(() => {
    refreshClasses();
  }, [refreshClasses]);

  useEffect(() => {
    refreshStudents();
  }, [refreshStudents]);

  useEffect(() => {
    if (!user) return;
    if (user.role === "teacher" && user.classId) {
      setSelectedClassId(user.classId);
    }
  }, [user]);

  // Class management
  const handleAddClass = async () => {
    if (!newClassName.trim()) return;
    try {
      const created = await addClass(newClassName.trim());
      setNewClassName("");
      setSelectedClassId(created.id);
      await refreshClasses();
      toast.success(`"${created.name}" анги үүсгэлээ`);
    } catch (error) {
      toast.error("Анги үүсгэхэд алдаа гарлаа");
      console.error(error);
    }
  };

  const handleUpdateClass = async () => {
    if (!editingClass || !editClassName.trim()) return;
    try {
      await updateClass(editingClass.id, editClassName.trim());
      setEditingClass(null);
      setEditClassName("");
      await refreshClasses();
      toast.success("Ангийн нэр шинэчлэгдлээ");
    } catch (error) {
      toast.error("Анги шинэчлэхэд алдаа гарлаа");
      console.error(error);
    }
  };

  const handleDeleteClass = async (cls: ClassInfo) => {
    try {
      const inClass = await getStudentsByClass(cls.id);
      for (const s of inClass) {
        try {
          await deleteFaceIdentity(s.id);
        } catch (e) {
          console.warn("MODEL_API identity устгахад алдаа:", e);
        }
      }
      await deleteClass(cls.id);
      if (selectedClassId === cls.id) setSelectedClassId("");
      await refreshClasses();
      await refreshStudents(); // clearing usually
      toast.success(`"${cls.name}" анги устгагдлаа`);
    } catch (error) {
      toast.error("Анги устгахад алдаа гарлаа");
      console.error(error);
    }
  };

  // Student management
  const handleAddStudent = async (blobs: Blob[]) => {
    if (!newStudentName.trim() || !selectedClassId || blobs.length === 0) return;

    setProcessing(true);
    setShowCapture(false);
    try {
      const coreOk = await checkFaceCoreHealth();
      if (!coreOk) {
        toast.error(
          "Нүүр таних сервер ажиллахгүй байна. MODEL_API асаана уу."
        );
        setProcessing(false);
        return;
      }

      // Эхний зургийг profile photo болгон хадгална
      const photoKey = `student-${crypto.randomUUID()}`;
      const photoUrl = await savePhoto(photoKey, blobs[0]);

      const photoUrls: string[] = [photoUrl];
      // Үлдсэн зургуудыг хадгална
      for (const blob of blobs.slice(1)) {
        const key = `student-${crypto.randomUUID()}`;
        const url = await savePhoto(key, blob);
        photoUrls.push(url);
      }

      const created = await addStudent(
        newStudentName.trim(),
        selectedClassId,
        [],
        photoUrls
      );

      // Бүх өнцгийн зургийг face recognition-д бүртгэнэ
      for (const blob of blobs) {
        await registerFaceForStudent(blob, created.id);
      }

      setNewStudentName("");
      setCapturedBlobs([]);
      setAddStudentOpen(false);
      await refreshStudents();
      await refreshClasses();
      toast.success(
        `"${newStudentName.trim()}" сурагчийг ${blobs.length} зурагтайгаар бүртгэлээ`
      );
    } catch (error) {
      toast.error("Сурагч бүртгэхэд алдаа гарлаа");
      console.error(error);
    } finally {
      setProcessing(false);
    }
  };

  const handleRenameStudent = async () => {
    if (!renameStudentId) return;
    const trimmed = renameValue.trim();
    if (!trimmed) {
      toast.error("Нэр хоосон байж болохгүй");
      return;
    }
    setRenameSaving(true);
    try {
      await renameStudent(renameStudentId, trimmed);
      setRenameStudentId(null);
      setRenameValue("");
      await refreshStudents();
      toast.success(`Нэр "${trimmed}" болж шинэчлэгдлээ`);
    } catch (error) {
      console.error(error);
      toast.error("Нэр шинэчлэхэд алдаа гарлаа");
    } finally {
      setRenameSaving(false);
    }
  };

  const handleDeleteStudent = async (student: Student) => {
    try {
      try {
        await deleteFaceIdentity(student.id);
      } catch (e) {
        console.warn("MODEL_API identity устгахад алдаа:", e);
      }
      await deleteStudent(student.id);
      await refreshStudents();
      await refreshClasses();
      toast.success(`"${student.name}" сурагчийг устгалаа`);
    } catch (error) {
      toast.error("Сурагч устгахад алдаа гарлаа");
      console.error(error);
    }
  };

  // Fine-tune: add more photos to improve recognition (multi-angle)
  const handleFineTuneComplete = async (blobs: Blob[], studentId: string) => {
    if (!studentId || blobs.length === 0) return;
    setProcessing(true);
    setFineTuneStudentId(null);
    try {
      const coreOk = await checkFaceCoreHealth();
      if (!coreOk) {
        toast.error(
          "Нүүр таних сервер ажиллахгүй байна. MODEL_API асаана уу."
        );
        setProcessing(false);
        return;
      }

      const student = students.find((s) => s.id === studentId);
      for (const blob of blobs) {
        const photoKey = `student-${crypto.randomUUID()}`;
        const photoUrl = await savePhoto(photoKey, blob);
        await addPhotoKeyToStudent(studentId, photoUrl);
        await registerFaceForStudent(blob, studentId);
      }

      await refreshStudents();
      toast.success(
        `"${student?.name}" сурагчийн нүүр таних чадварыг сайжруулах ${blobs.length} зураг нэмлээ`
      );
    } catch (error) {
      toast.error("Зураг нэмэхэд алдаа гарлаа");
      console.error(error);
    } finally {
      setProcessing(false);
    }
  };

  const selectedClass = classes.find((c) => c.id === selectedClassId);
  const isTeacherReadOnly = user?.role === "teacher";

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Сурагчдын бүртгэл
        </h1>
        <p className="text-sm text-muted-foreground">
          Анги, сурагчдыг бүртгэх
        </p>
      </div>

      <Tabs defaultValue="students" className="w-full">
        <TabsList className="grid w-full grid-cols-2 sm:w-auto sm:grid-cols-none sm:flex">
          <TabsTrigger value="students" className="gap-2">
            <Users className="h-4 w-4" />
            Сурагчид
          </TabsTrigger>
          {(!user?.classId || user.role !== "teacher") && (
            <TabsTrigger value="classes" className="gap-2">
              <BookOpen className="h-4 w-4" />
              Ангиуд
            </TabsTrigger>
          )}
        </TabsList>

        {/* Students Tab */}
        <TabsContent value="students" className="flex flex-col gap-4">
          {/* Class selector + add student */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <Label className="text-foreground">Анги сонгох</Label>
              <Select
                value={selectedClassId}
                onValueChange={(v) => {
                  if (user?.role === "teacher" && user.classId) return;
                  setSelectedClassId(v);
                }}
                disabled={user?.role === "teacher" && !!user.classId}
              >
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Анги сонгоно уу" />
                </SelectTrigger>
                <SelectContent>
                  {classes.map((cls) => (
                    <SelectItem key={cls.id} value={cls.id}>
                      {cls.name} ({cls.studentIds.length})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {user?.role === "teacher" && user.classId && (
                <p className="mt-1.5 text-xs text-muted-foreground">
                  Та зөвхөн өөрийн ангийг харах эрхтэй.
                </p>
              )}
            </div>
            {selectedClassId && !isTeacherReadOnly && (
              <Dialog
                open={addStudentOpen}
                onOpenChange={(open) => {
                  setAddStudentOpen(open);
                  if (!open) {
                    setShowCapture(false);
                    setCapturedBlobs([]);
                    setNewStudentName("");
                  }
                }}
              >
                <DialogTrigger asChild>
                  <Button className="gap-2">
                    <Plus className="h-4 w-4" />
                    Сурагч нэмэх
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-lg">
                  <DialogHeader>
                    <DialogTitle className="text-foreground">
                      Шинэ сурагч бүртгэх
                    </DialogTitle>
                  </DialogHeader>

                  {!showCapture ? (
                    /* Алхам 1: Нэр оруулах */
                    <div className="flex flex-col gap-4">
                      <div>
                        <Label
                          htmlFor="student-name"
                          className="text-foreground"
                        >
                          Сурагчийн нэр
                        </Label>
                        <Input
                          id="student-name"
                          value={newStudentName}
                          onChange={(e) => setNewStudentName(e.target.value)}
                          placeholder="Нэр оруулна уу"
                          className="mt-1"
                          onKeyDown={(e) => {
                            if (
                              e.key === "Enter" &&
                              newStudentName.trim()
                            ) {
                              setShowCapture(true);
                            }
                          }}
                        />
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Нэр оруулсны дараа сурагч өөрөө 4 өнцгийн зураг авна.
                      </p>
                      <DialogFooter>
                        <DialogClose asChild>
                          <Button variant="outline">Болих</Button>
                        </DialogClose>
                        <Button
                          onClick={() => setShowCapture(true)}
                          disabled={!newStudentName.trim()}
                          className="gap-2"
                        >
                          Зураг авах руу →
                        </Button>
                      </DialogFooter>
                    </div>
                  ) : processing ? (
                    /* Боловсруулж байна */
                    <div className="flex flex-col items-center gap-3 py-10">
                      <Loader2 className="h-8 w-8 animate-spin text-primary" />
                      <p className="text-sm text-muted-foreground">
                        Бүртгэж байна...
                      </p>
                    </div>
                  ) : (
                    /* Алхам 2: Камераар зураг авах */
                    <div className="flex flex-col gap-3">
                      <p className="text-sm text-muted-foreground">
                        <span className="font-medium text-foreground">
                          {newStudentName}
                        </span>{" "}
                        — 4 өнцгөөс нүүрний зураг авна уу
                      </p>
                      <StudentCameraCapture
                        onComplete={(blobs) => {
                          setCapturedBlobs(blobs);
                          handleAddStudent(blobs);
                        }}
                        onCancel={() => setShowCapture(false)}
                      />
                    </div>
                  )}
                </DialogContent>
              </Dialog>
            )}
          </div>

          {/* Students list */}
          {!selectedClassId ? (
            <Card>
              <CardContent className="flex flex-col items-center gap-2 py-12">
                <BookOpen className="h-10 w-10 text-muted-foreground/40" />
                <p className="text-sm text-muted-foreground">
                  {classes.length === 0
                    ? 'Эхлээд анги үүсгэнэ үү. "Ангиуд" таб руу очно уу.'
                    : "Анги сонгоно уу"}
                </p>
              </CardContent>
            </Card>
          ) : students.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center gap-2 py-12">
                <Users className="h-10 w-10 text-muted-foreground/40" />
                <p className="text-sm text-muted-foreground">
                  {`"${selectedClass?.name}" ангид сурагч байхгүй байна`}
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {students.map((student) => (
                <Card key={student.id}>
                  <CardContent className="flex items-start gap-3 p-4">
                    <div className="flex h-14 w-14 flex-shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">
                      {studentPhotos[student.id] ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={studentPhotos[student.id]}
                          alt={student.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <Users className="h-6 w-6 text-muted-foreground" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="truncate font-medium text-foreground">
                        {student.name}
                      </p>
                      <div className="mt-1 flex items-center gap-2">
                        <Badge
                          variant="secondary"
                          className="text-xs bg-primary/10 text-primary"
                        >
                          <ScanFace className="mr-1 h-3 w-3" />
                          {(student.photoKeys?.length ?? 0)} зураг
                        </Badge>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1">
                        <Dialog
                          open={renameStudentId === student.id}
                          onOpenChange={(open) => {
                            if (open) {
                              setRenameStudentId(student.id);
                              setRenameValue(student.name);
                            } else {
                              setRenameStudentId(null);
                              setRenameValue("");
                            }
                          }}
                        >
                          <DialogTrigger asChild>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 gap-1 px-2 text-xs"
                            >
                              <Edit2 className="h-3 w-3" />
                              Нэр засах
                            </Button>
                          </DialogTrigger>
                          <DialogContent>
                            <DialogHeader>
                              <DialogTitle className="text-foreground">
                                Сурагчийн нэр засах
                              </DialogTitle>
                            </DialogHeader>
                            <div className="flex flex-col gap-2">
                              <Label htmlFor={`rename-${student.id}`}>
                                Шинэ нэр
                              </Label>
                              <Input
                                id={`rename-${student.id}`}
                                value={renameValue}
                                onChange={(e) => setRenameValue(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" && renameValue.trim()) {
                                    void handleRenameStudent();
                                  }
                                }}
                                autoFocus
                              />
                              <p className="text-xs text-muted-foreground">
                                Нэр зөвхөн харагдах бичлэгт нөлөөлнө — AI
                                загварт сурсан царай хэвээрээ байна.
                              </p>
                            </div>
                            <DialogFooter>
                              <DialogClose asChild>
                                <Button variant="outline">Болих</Button>
                              </DialogClose>
                              <Button
                                onClick={() => void handleRenameStudent()}
                                disabled={renameSaving || !renameValue.trim()}
                              >
                                {renameSaving ? (
                                  <Loader2 className="mr-1 h-4 w-4 animate-spin" />
                                ) : null}
                                Хадгалах
                              </Button>
                            </DialogFooter>
                          </DialogContent>
                        </Dialog>
                        {!isTeacherReadOnly && (
                          <>
                            <Dialog
                              open={fineTuneStudentId === student.id}
                              onOpenChange={(open) =>
                                setFineTuneStudentId(open ? student.id : null)
                              }
                            >
                              <DialogTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-7 gap-1 px-2 text-xs"
                                >
                                  <ImagePlus className="h-3 w-3" />
                                  Зураг нэмэх
                                </Button>
                              </DialogTrigger>
                              <DialogContent className="max-w-lg">
                                <DialogHeader>
                                  <DialogTitle className="text-foreground">
                                    {`"${student.name}" - Нүүр таних сайжруулах`}
                                  </DialogTitle>
                                </DialogHeader>
                                {processing ? (
                                  <div className="flex flex-col items-center gap-3 py-10">
                                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                                    <p className="text-sm text-muted-foreground">
                                      Боловсруулж байна...
                                    </p>
                                  </div>
                                ) : (
                                  <>
                                    <p className="text-sm text-muted-foreground">
                                      Өөр өнцгөөс нүүрний зураг нэмснээр таних
                                      чадвар сайжирна.
                                    </p>
                                    <StudentCameraCapture
                                      onComplete={(blobs) => {
                                        handleFineTuneComplete(blobs, student.id);
                                      }}
                                      onCancel={() => setFineTuneStudentId(null)}
                                    />
                                  </>
                                )}
                              </DialogContent>
                            </Dialog>
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-7 gap-1 px-2 text-xs text-destructive hover:text-destructive"
                                >
                                  <Trash2 className="h-3 w-3" />
                                  Устгах
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle className="text-foreground">
                                    Сурагч устгах
                                  </AlertDialogTitle>
                                  <AlertDialogDescription>
                                    {`"${student.name}" сурагчийг устгахдаа итгэлтэй байна уу? Энэ үйлдлийг буцаах боломжгүй.`}
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>Болих</AlertDialogCancel>
                                  <AlertDialogAction
                                    onClick={() => handleDeleteStudent(student)}
                                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                  >
                                    Устгах
                                  </AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          </>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* Classes Tab */}
        {(!user?.classId || user.role !== "teacher") && (
          <TabsContent value="classes" className="flex flex-col gap-4">
          {/* Add class form */}
          <Card>
            <CardHeader>
              <CardTitle className="text-foreground">Шинэ анги нэмэх</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAddClass();
                }}
                className="flex gap-2"
              >
                <Input
                  value={newClassName}
                  onChange={(e) => setNewClassName(e.target.value)}
                  placeholder="Ангийн нэр, жнь: 10А"
                  className="flex-1"
                />
                <Button type="submit" disabled={!newClassName.trim()}>
                  <Plus className="mr-1 h-4 w-4" />
                  Нэмэх
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Classes list */}
          {classes.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center gap-2 py-12">
                <BookOpen className="h-10 w-10 text-muted-foreground/40" />
                <p className="text-sm text-muted-foreground">
                  Анги үүсгэнэ үү
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {classes.map((cls) => (
                <Card key={cls.id}>
                  <CardContent className="flex items-center justify-between p-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                        <BookOpen className="h-5 w-5 text-primary" />
                      </div>
                      <div>
                        <p className="font-medium text-foreground">
                          {cls.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {cls.studentIds.length} сурагч
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-1">
                      <Dialog
                        open={editingClass?.id === cls.id}
                        onOpenChange={(open) => {
                          if (open) {
                            setEditingClass(cls);
                            setEditClassName(cls.name);
                          } else {
                            setEditingClass(null);
                          }
                        }}
                      >
                        <DialogTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-8 w-8">
                            <Edit2 className="h-4 w-4" />
                            <span className="sr-only">Засах</span>
                          </Button>
                        </DialogTrigger>
                        <DialogContent>
                          <DialogHeader>
                            <DialogTitle className="text-foreground">
                              Ангийн нэр засах
                            </DialogTitle>
                          </DialogHeader>
                          <Input
                            value={editClassName}
                            onChange={(e) => setEditClassName(e.target.value)}
                          />
                          <DialogFooter>
                            <DialogClose asChild>
                              <Button variant="outline">Болих</Button>
                            </DialogClose>
                            <Button onClick={handleUpdateClass}>
                              Хадгалах
                            </Button>
                          </DialogFooter>
                        </DialogContent>
                      </Dialog>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-destructive hover:text-destructive"
                          >
                            <Trash2 className="h-4 w-4" />
                            <span className="sr-only">Устгах</span>
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle className="text-foreground">
                              Анги устгах
                            </AlertDialogTitle>
                            <AlertDialogDescription>
                              {`"${cls.name}" анги болон доторх бүх сурагчид устгагдана. Энэ үйлдлийг буцаах боломжгүй.`}
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Болих</AlertDialogCancel>
                            <AlertDialogAction
                              onClick={() => handleDeleteClass(cls)}
                              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                            >
                              Устгах
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
