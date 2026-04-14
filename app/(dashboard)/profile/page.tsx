"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Circle, Loader2, Lock } from "lucide-react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { ExperienceSection } from "./_components/experience-section";
import { EducationSection } from "./_components/education-section";
import { SkillsSection } from "./_components/skills-section";

// ---------------------------------------------------------------------------
// Section schemas
// ---------------------------------------------------------------------------
const identitySchema = z.object({
  firstName: z.string().min(1, "First name is required").max(50),
  lastName: z.string().min(1, "Last name is required").max(50),
  headline: z.string().max(120, "Headline must be 120 characters or fewer").optional(),
  phone: z.string().max(30, "Phone must be 30 characters or fewer").optional(),
  location: z.string().max(200, "Location must be 200 characters or fewer").optional(),
  linkedIn: z.string().max(300, "LinkedIn URL must be 300 characters or fewer").optional(),
  website: z.string().max(300, "Website must be 300 characters or fewer").optional(),
});

const summarySchema = z.object({
  summary: z.string().max(2000, "Summary must be 2000 characters or fewer").optional(),
});

const careerPreferencesSchema = z.object({
  targetRolesText: z.string().max(1000, "Target roles must be 1000 characters or fewer"),
  targetLocationsText: z.string().max(1000, "Target locations must be 1000 characters or fewer"),
  workMode: z.string().max(100, "Work mode must be 100 characters or fewer").optional(),
  salaryNote: z.string().max(300, "Salary note must be 300 characters or fewer").optional(),
});

type IdentityFormValues = z.infer<typeof identitySchema>;
type SummaryFormValues = z.infer<typeof summarySchema>;
type CareerPreferencesFormValues = z.infer<typeof careerPreferencesSchema>;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function parseCommaSeparatedList(value: string): string[] {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function formatListForTextarea(value: string[] | null | undefined): string {
  return value?.join(", ") ?? "";
}

type ProfileSnapshot = {
  firstName: string;
  lastName: string;
  headline: string;
  phone: string;
  location: string;
  linkedIn: string;
  website: string;
  summary: string;
  targetRoles: string[];
  targetLocations: string[];
  workMode: string;
  salaryNote: string;
};

// Completion tracks the 6 scalar identity/summary fields.
// List-type sections (experience, education, skills, career preferences)
// live in their own tabs and are not part of this scalar count.
function getCompletionCount(values: ProfileSnapshot): number {
  const trackedChecks = [
    values.firstName.trim(),
    values.lastName.trim(),
    values.headline.trim(),
    values.phone.trim(),
    values.location.trim(),
    values.summary.trim(),
  ];

  return trackedChecks.filter(Boolean).length;
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------
export default function ProfilePage() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(true);
  const [userEmail, setUserEmail] = useState("");

  const [isSavingIdentity, setIsSavingIdentity] = useState(false);
  const [isSavingSummary, setIsSavingSummary] = useState(false);
  const [isSavingCareer, setIsSavingCareer] = useState(false);

  const [profileSnapshot, setProfileSnapshot] = useState<ProfileSnapshot>({
    firstName: "",
    lastName: "",
    headline: "",
    phone: "",
    location: "",
    linkedIn: "",
    website: "",
    summary: "",
    targetRoles: [],
    targetLocations: [],
    workMode: "",
    salaryNote: "",
  });

  const identityForm = useForm<IdentityFormValues>({
    resolver: zodResolver(identitySchema),
    defaultValues: {
      firstName: "",
      lastName: "",
      headline: "",
      phone: "",
      location: "",
      linkedIn: "",
      website: "",
    },
  });

  const summaryForm = useForm<SummaryFormValues>({
    resolver: zodResolver(summarySchema),
    defaultValues: {
      summary: "",
    },
  });

  const careerForm = useForm<CareerPreferencesFormValues>({
    resolver: zodResolver(careerPreferencesSchema),
    defaultValues: {
      targetRolesText: "",
      targetLocationsText: "",
      workMode: "",
      salaryNote: "",
    },
  });

  const completionCount = useMemo(() => getCompletionCount(profileSnapshot), [profileSnapshot]);
  const completionTotal = 6;

  useEffect(() => {
    async function loadProfile() {
      try {
        const res = await fetch("/api/profile");
        if (res.status === 401) {
          router.push("/login");
          return;
        }
        if (!res.ok) return;

        const data = await res.json();

        if (data.email) {
          setUserEmail(data.email);
        }

        const profile = data.profile ?? null;

        const nextSnapshot: ProfileSnapshot = {
          firstName: profile?.firstName ?? "",
          lastName: profile?.lastName ?? "",
          headline: profile?.headline ?? "",
          phone: profile?.phone ?? "",
          location: profile?.location ?? "",
          linkedIn: profile?.linkedIn ?? "",
          website: profile?.website ?? "",
          summary: profile?.summary ?? "",
          targetRoles: profile?.targetRoles ?? [],
          targetLocations: profile?.targetLocations ?? [],
          workMode: profile?.workMode ?? "",
          salaryNote: profile?.salaryNote ?? "",
        };

        setProfileSnapshot(nextSnapshot);

        identityForm.reset({
          firstName: nextSnapshot.firstName,
          lastName: nextSnapshot.lastName,
          headline: nextSnapshot.headline,
          phone: nextSnapshot.phone,
          location: nextSnapshot.location,
          linkedIn: nextSnapshot.linkedIn,
          website: nextSnapshot.website,
        });

        summaryForm.reset({
          summary: nextSnapshot.summary,
        });

        careerForm.reset({
          targetRolesText: formatListForTextarea(nextSnapshot.targetRoles),
          targetLocationsText: formatListForTextarea(nextSnapshot.targetLocations),
          workMode: nextSnapshot.workMode,
          salaryNote: nextSnapshot.salaryNote,
        });
      } catch {
        toast.error("Unable to load profile.");
      } finally {
        setIsLoading(false);
      }
    }

    loadProfile();
  }, [router, careerForm, identityForm, summaryForm]);

  async function saveSection(
    payload: Record<string, unknown>,
    onSuccess: () => void,
    successMessage: string
  ) {
    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const data = await res.json();

    if (!res.ok) {
      if (data.fields) {
        toast.error("Please fix the validation errors and try again.");
      } else {
        toast.error(data.error ?? "Something went wrong. Please try again.");
      }
      return false;
    }

    onSuccess();
    toast.success(successMessage);
    return true;
  }

  async function handleSaveIdentity(values: IdentityFormValues) {
    setIsSavingIdentity(true);
    try {
      await saveSection(
        values,
        () => {
          setProfileSnapshot((prev) => ({
            ...prev,
            firstName: values.firstName,
            lastName: values.lastName,
            headline: values.headline ?? "",
            phone: values.phone ?? "",
            location: values.location ?? "",
            linkedIn: values.linkedIn ?? "",
            website: values.website ?? "",
          }));
        },
        "Identity & contact saved."
      );
    } catch {
      toast.error("Unable to reach the server. Please try again.");
    } finally {
      setIsSavingIdentity(false);
    }
  }

  async function handleSaveSummary(values: SummaryFormValues) {
    setIsSavingSummary(true);
    try {
      await saveSection(
        values,
        () => {
          setProfileSnapshot((prev) => ({
            ...prev,
            summary: values.summary ?? "",
          }));
        },
        "Professional summary saved."
      );
    } catch {
      toast.error("Unable to reach the server. Please try again.");
    } finally {
      setIsSavingSummary(false);
    }
  }

  async function handleSaveCareer(values: CareerPreferencesFormValues) {
    setIsSavingCareer(true);
    try {
      const payload = {
        targetRoles: parseCommaSeparatedList(values.targetRolesText),
        targetLocations: parseCommaSeparatedList(values.targetLocationsText),
        workMode: values.workMode ?? "",
        salaryNote: values.salaryNote ?? "",
      };

      await saveSection(
        payload,
        () => {
          setProfileSnapshot((prev) => ({
            ...prev,
            targetRoles: payload.targetRoles,
            targetLocations: payload.targetLocations,
            workMode: payload.workMode,
            salaryNote: payload.salaryNote,
          }));
        },
        "Career preferences saved."
      );
    } catch {
      toast.error("Unable to reach the server. Please try again.");
    } finally {
      setIsSavingCareer(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">Profile</h1>
        <p className="text-muted-foreground text-sm">
          Your professional background and career preferences.
        </p>
      </div>

      <div className="bg-card ring-foreground/10 flex items-center gap-3 rounded-xl p-4 ring-1">
        {completionCount === completionTotal ? (
          <CheckCircle2 className="h-5 w-5 shrink-0 text-green-600" />
        ) : (
          <Circle className="text-muted-foreground h-5 w-5 shrink-0" />
        )}
        <div>
          <p className="text-sm font-medium">
            Profile completion: {completionCount} / {completionTotal} fields
          </p>
          <p className="text-muted-foreground text-xs">
            {completionCount === completionTotal
              ? "All key fields are filled out."
              : "Fill in your details to complete your profile."}
          </p>
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center gap-2 py-4 text-sm">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span className="text-muted-foreground">Loading profile…</span>
        </div>
      ) : (
        <Tabs defaultValue="identity" className="w-full">
          <TabsList
            variant="line"
            className="mb-6 h-auto w-full justify-start gap-0 rounded-none border-b bg-transparent pb-0"
          >
            <TabsTrigger
              value="identity"
              className="[&::after]:bg-foreground rounded-none px-4 pb-3"
            >
              Identity &amp; Contact
            </TabsTrigger>
            <TabsTrigger
              value="experience"
              className="[&::after]:bg-foreground rounded-none px-4 pb-3"
            >
              Experience
            </TabsTrigger>
            <TabsTrigger
              value="education"
              className="[&::after]:bg-foreground rounded-none px-4 pb-3"
            >
              Education
            </TabsTrigger>
            <TabsTrigger value="skills" className="[&::after]:bg-foreground rounded-none px-4 pb-3">
              Skills
            </TabsTrigger>
            <TabsTrigger value="career" className="[&::after]:bg-foreground rounded-none px-4 pb-3">
              Career Preferences
            </TabsTrigger>
          </TabsList>

          {/* Identity & Contact tab */}
          <TabsContent value="identity">
            <div className="flex flex-col gap-6">
              <Form {...identityForm}>
                <Card className="w-full shadow-sm">
                  <CardHeader className="pb-4">
                    <CardTitle className="text-lg">Identity &amp; Contact</CardTitle>
                    <CardDescription>Your name and contact information.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="bg-muted/50 text-muted-foreground flex items-center gap-2 rounded-md px-3 py-2 text-xs">
                      <Lock className="h-3.5 w-3.5" />
                      <span>
                        First name, last name, and email can only be changed in{" "}
                        <a href="/settings" className="font-medium underline">
                          Settings
                        </a>
                        .
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <FormField
                        control={identityForm.control}
                        name="firstName"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="font-semibold">First name *</FormLabel>
                            <FormControl>
                              <Input
                                {...field}
                                disabled
                                className="bg-muted/50 cursor-not-allowed"
                                placeholder="First name"
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={identityForm.control}
                        name="lastName"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="font-semibold">Last name *</FormLabel>
                            <FormControl>
                              <Input
                                {...field}
                                disabled
                                className="bg-muted/50 cursor-not-allowed"
                                placeholder="Last name"
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>

                    <div>
                      <label className="text-sm font-semibold">Email</label>
                      <Input
                        value={userEmail}
                        disabled
                        className="bg-muted/50 mt-1 cursor-not-allowed"
                      />
                    </div>

                    <FormField
                      control={identityForm.control}
                      name="headline"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="font-semibold">Headline</FormLabel>
                          <FormControl>
                            <Input {...field} placeholder="e.g. Senior Software Engineer" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <div className="grid grid-cols-2 gap-4">
                      <FormField
                        control={identityForm.control}
                        name="phone"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="font-semibold">Phone</FormLabel>
                            <FormControl>
                              <Input {...field} placeholder="(555) 123-4567" />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={identityForm.control}
                        name="location"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="font-semibold">Location</FormLabel>
                            <FormControl>
                              <Input {...field} placeholder="e.g. New York, NY" />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <FormField
                        control={identityForm.control}
                        name="linkedIn"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="font-semibold">LinkedIn URL</FormLabel>
                            <FormControl>
                              <Input {...field} placeholder="https://linkedin.com/in/..." />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={identityForm.control}
                        name="website"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="font-semibold">Website</FormLabel>
                            <FormControl>
                              <Input {...field} placeholder="https://your-site.com" />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>

                    <Button
                      type="button"
                      className="w-full"
                      disabled={isSavingIdentity}
                      onClick={identityForm.handleSubmit(handleSaveIdentity)}
                    >
                      {isSavingIdentity && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      {isSavingIdentity ? "Saving…" : "Save Identity & Contact"}
                    </Button>
                  </CardContent>
                </Card>
              </Form>

              <Form {...summaryForm}>
                <Card className="w-full shadow-sm">
                  <CardHeader className="pb-4">
                    <CardTitle className="text-lg">Professional Summary</CardTitle>
                    <CardDescription>
                      A brief paragraph about your background and goals.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <FormField
                      control={summaryForm.control}
                      name="summary"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="font-semibold">Summary</FormLabel>
                          <FormControl>
                            <textarea
                              {...field}
                              className="border-input bg-background placeholder:text-muted-foreground focus-visible:ring-ring flex min-h-[120px] w-full rounded-md border px-3 py-2 text-sm focus-visible:ring-2 focus-visible:outline-none"
                              placeholder="Write a brief summary about your professional background, key skills, and career objectives…"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <Button
                      type="button"
                      className="w-full"
                      disabled={isSavingSummary}
                      onClick={summaryForm.handleSubmit(handleSaveSummary)}
                    >
                      {isSavingSummary && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      {isSavingSummary ? "Saving…" : "Save Professional Summary"}
                    </Button>
                  </CardContent>
                </Card>
              </Form>
            </div>
          </TabsContent>

          {/* Experience tab */}
          <TabsContent value="experience">
            <ExperienceSection />
          </TabsContent>

          {/* Education tab */}
          <TabsContent value="education">
            <EducationSection />
          </TabsContent>

          {/* Skills tab */}
          <TabsContent value="skills">
            <SkillsSection />
          </TabsContent>

          {/* Career Preferences tab */}
          <TabsContent value="career">
            <Form {...careerForm}>
              <Card className="w-full shadow-sm">
                <CardHeader className="pb-4">
                  <CardTitle className="text-lg">Career Preferences</CardTitle>
                  <CardDescription>
                    Your target roles, preferred locations, and work preferences.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <FormField
                    control={careerForm.control}
                    name="targetRolesText"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="font-semibold">Target roles</FormLabel>
                        <FormControl>
                          <textarea
                            {...field}
                            className="border-input bg-background placeholder:text-muted-foreground focus-visible:ring-ring flex min-h-[100px] w-full rounded-md border px-3 py-2 text-sm focus-visible:ring-2 focus-visible:outline-none"
                            placeholder="Enter roles separated by commas, e.g. Software Engineer, Product Analyst, Data Analyst"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={careerForm.control}
                    name="targetLocationsText"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="font-semibold">Target locations</FormLabel>
                        <FormControl>
                          <textarea
                            {...field}
                            className="border-input bg-background placeholder:text-muted-foreground focus-visible:ring-ring flex min-h-[100px] w-full rounded-md border px-3 py-2 text-sm focus-visible:ring-2 focus-visible:outline-none"
                            placeholder="Enter locations separated by commas, e.g. New York, Remote, Jersey City"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={careerForm.control}
                    name="workMode"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="font-semibold">Work mode</FormLabel>
                        <FormControl>
                          <select
                            {...field}
                            className="border-input bg-background placeholder:text-muted-foreground focus-visible:ring-ring flex h-9 w-full rounded-md border px-3 py-2 text-sm focus-visible:ring-2 focus-visible:outline-none"
                          >
                            <option value="">— Select —</option>
                            <option value="Remote">Remote</option>
                            <option value="Hybrid">Hybrid</option>
                            <option value="On-site">On-site</option>
                            <option value="Open to any">Open to any</option>
                          </select>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={careerForm.control}
                    name="salaryNote"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="font-semibold">Salary note</FormLabel>
                        <FormControl>
                          <Input {...field} placeholder="e.g. Open to discussion, Targeting 80k+" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <Button
                    type="button"
                    className="w-full"
                    disabled={isSavingCareer}
                    onClick={careerForm.handleSubmit(handleSaveCareer)}
                  >
                    {isSavingCareer && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    {isSavingCareer ? "Saving…" : "Save Career Preferences"}
                  </Button>
                </CardContent>
              </Card>
            </Form>
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
