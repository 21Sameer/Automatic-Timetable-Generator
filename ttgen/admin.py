from django.contrib import admin
from .models import Batch, Section, Subject, Teacher, Classroom, TimetableEntry

admin.site.register(Batch)
admin.site.register(Section)
admin.site.register(Subject)
admin.site.register(Teacher)
admin.site.register(Classroom)
admin.site.register(TimetableEntry)
# Register your models here.
