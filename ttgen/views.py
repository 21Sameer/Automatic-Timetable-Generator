from django.shortcuts import render
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from .models import Batch, Section, Subject, Teacher, Classroom, TimetableEntry
from .serializers import (
    BatchSerializer, SectionSerializer, SubjectSerializer, TeacherSerializer,
    ClassroomSerializer, TimetableEntrySerializer
)
from .ga_scheduler import generate_timetable, generate_timetable_for_all
from rest_framework.decorators import api_view
from .utils.export_utils import export_timetable_to_excel, export_timetable_to_pdf
import logging

logger = logging.getLogger(__name__)

class BatchViewSet(viewsets.ModelViewSet):
    queryset = Batch.objects.all()
    serializer_class = BatchSerializer

class SectionViewSet(viewsets.ModelViewSet):
    queryset = Section.objects.all()
    serializer_class = SectionSerializer

class SubjectViewSet(viewsets.ModelViewSet):
    queryset = Subject.objects.all()
    serializer_class = SubjectSerializer

    def get_queryset(self):
        queryset = Subject.objects.all()
        batch_id = self.request.query_params.get('batch_id')
        if batch_id:
            queryset = queryset.filter(batches__id=batch_id)
        return queryset

class TeacherViewSet(viewsets.ModelViewSet):
    queryset = Teacher.objects.all()
    serializer_class = TeacherSerializer

    def get_queryset(self):
        queryset = Teacher.objects.all()
        batch_id = self.request.query_params.get('batch_id')
        if batch_id:
            queryset = queryset.filter(batches__id=batch_id)
        return queryset

class ClassroomViewSet(viewsets.ModelViewSet):
    queryset = Classroom.objects.all()
    serializer_class = ClassroomSerializer

class TimetableEntryViewSet(viewsets.ModelViewSet):
    @action(detail=False, methods=['get'], url_path='all')
    def all_timetables(self, request):
        # Return all timetable entries for all batches, with batch and section info
        entries = TimetableEntry.objects.select_related('section__batch', 'subject', 'teacher', 'classroom').all()
        result = []
        for entry in entries:
            result.append({
                'batch_id': entry.section.batch.id,
                'batch': entry.section.batch.name,
                'section': entry.section.name,
                'day': entry.day,
                'period': entry.period,
                'subject': entry.subject.name,
                'subject_code': getattr(entry.subject, 'code', ''),
                'teacher': entry.teacher.name,
                'classroom': entry.classroom.name if entry.classroom else '',
                'duration_hours': getattr(entry.subject, 'duration_hours', 1.5),
            })
        return Response(result)
    queryset = TimetableEntry.objects.all()
    serializer_class = TimetableEntrySerializer

    def get_queryset(self):
        queryset = TimetableEntry.objects.all()
        section_id = self.request.query_params.get('section_id')
        teacher_id = self.request.query_params.get('teacher_id')
        if section_id:
            queryset = queryset.filter(section_id=section_id)
        if teacher_id:
            queryset = queryset.filter(teacher_id=teacher_id)
        return queryset

    @action(detail=False, methods=['post'])
    def generate(self, request):
        logger.info('Timetable generation requested')
        try:
            batch_id = request.data.get('batch_id')
            if not batch_id:
                return Response({'error': 'batch_id is required'}, status=status.HTTP_400_BAD_REQUEST)
            result = generate_timetable(batch_id)
            logger.info(f'Generation result: {result}')
            if result['success']:
                return Response({'status': 'generated'}, status=status.HTTP_201_CREATED)
            else:
                return Response({'error': result.get('error', 'Unknown error')}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            logger.exception('Error during timetable generation')
            return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    @action(detail=False, methods=['post'])
    def generate_all(self, request):
        try:
            result = generate_timetable_for_all()
            # result should be a list of dicts: [{batch_name, section_name, entries: [...]}, ...]
            return Response({'timetables': result}, status=status.HTTP_200_OK)
        except Exception as e:
            logger.exception('Error during timetable generation for all')
            return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    @action(detail=False, methods=['get'])
    def export_html(self, request):
        section_id = request.query_params.get('section_id')
        teacher_id = request.query_params.get('teacher_id')
        queryset = self.get_queryset()
        # Simple HTML export
        html = '<html><head><title>Timetable Export</title></head><body>'
        html += '<h2>Timetable</h2><table border="1"><tr><th>Day</th><th>Period</th><th>Section</th><th>Subject</th><th>Teacher</th><th>Classroom</th></tr>'
        for entry in queryset:
            html += f'<tr><td>{entry.day}</td><td>{entry.period}</td><td>{entry.section.name}</td><td>{entry.subject.name}</td><td>{entry.teacher.name}</td><td>{entry.classroom.name}</td></tr>'
        html += '</table></body></html>'
        return Response(html, content_type='text/html')

    @action(detail=False, methods=['get'])
    def export_csv(self, request):
        import csv
        from io import StringIO
        section_id = request.query_params.get('section_id')
        teacher_id = request.query_params.get('teacher_id')
        queryset = self.get_queryset()
        output = StringIO()
        writer = csv.writer(output)
        writer.writerow(['Day', 'Period', 'Section', 'Subject', 'Teacher', 'Classroom'])
        for entry in queryset:
            writer.writerow([entry.day, entry.period, entry.section.name, entry.subject.name, entry.teacher.name, entry.classroom.name])
        return Response(output.getvalue(), content_type='text/csv')

    @action(detail=False, methods=['get'])
    def export_pdf(self, request):
        from io import BytesIO
        from reportlab.lib.pagesizes import letter
        from reportlab.pdfgen import canvas
        section_id = request.query_params.get('section_id')
        teacher_id = request.query_params.get('teacher_id')
        queryset = self.get_queryset()
        if section_id:
            queryset = queryset.filter(section__id=section_id)
        print(f"PDF Export: section_id={section_id}, teacher_id={teacher_id}, entries={queryset.count()}")
        buffer = BytesIO()
        p = canvas.Canvas(buffer, pagesize=letter)
        p.setFont('Helvetica-Bold', 14)
        # Get section and batch info
        section_obj = None
        if section_id:
            from .models import Section
            try:
                section_obj = Section.objects.select_related('batch').get(id=section_id)
            except Section.DoesNotExist:
                section_obj = None
        # Heading
        y = 770
        if section_obj:
            p.drawString(30, y, f"Timetable for {section_obj.batch.name} - Section {section_obj.name}")
        else:
            p.drawString(30, y, "Timetable")
        y -= 30
        # Table grid setup
        DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']
        PERIODS = [1, 2, 3, 4, 5, 6]
        PERIOD_TIMINGS = {
            1: "08:00–09:30",
            2: "09:30–11:00",
            3: "11:00–12:30",
            4: "12:30–14:00",
            5: "14:00–15:30",
            6: "15:30–17:00",
        }
        cell_width = 90
        cell_height = 40
        start_x = 80
        start_y = y
        # Draw column headers (period times), centered and flush with top border
        p.setFont('Helvetica-Bold', 11)
        header_y = start_y + 5  # Slightly above the top border
        p.drawCentredString(start_x - 35, header_y, "Day/Time")
        for idx, period in enumerate(PERIODS):
            center_x = start_x + idx * cell_width + cell_width // 2
            p.drawCentredString(center_x, header_y, PERIOD_TIMINGS[period])

        # Draw rows (days)
        p.setFont('Helvetica', 11)
        timetable_map = {(e.day, e.period): e for e in queryset}
        for day_idx, day in enumerate(DAYS):
            y_row = start_y - (day_idx + 1) * cell_height
            # Center day label vertically in row
            p.drawCentredString(start_x - 35, y_row + cell_height // 2 - 4, day)
            for per_idx, period in enumerate(PERIODS):
                x_col = start_x + per_idx * cell_width
                entry = timetable_map.get((day_idx, period))
                if entry:
                    subj = entry.subject.name
                    teacher = entry.teacher.name
                    classroom = entry.classroom.name if entry.classroom else ""
                    cell_lines = [subj, teacher, classroom]
                    cell_lines = [line for line in cell_lines if line]
                else:
                    cell_lines = ["-"]
                # Draw cell box
                p.rect(x_col, y_row, cell_width, cell_height)
                # Center text in cell (vertically and horizontally)
                total_lines = len(cell_lines)
                for lidx, line in enumerate(cell_lines):
                    # Calculate vertical position for each line
                    text_y = y_row + cell_height/2 + (total_lines/2 - lidx - 0.5)*12
                    p.drawCentredString(x_col + cell_width/2, text_y, line)
        # Draw outer border
        table_width = len(PERIODS) * cell_width
        table_height = len(DAYS) * cell_height
        p.rect(start_x, start_y - table_height, table_width, table_height)
        p.showPage()
        p.save()
        pdf = buffer.getvalue()
        buffer.close()
        from django.http import HttpResponse
        response = HttpResponse(pdf, content_type='application/pdf')
        response['Content-Disposition'] = 'attachment; filename="timetable.pdf"'
        return response

@api_view(['GET'])
def download_excel(request, section_id):
    return export_timetable_to_excel(section_id)

@api_view(['GET'])
def download_pdf(request, section_id):
    return export_timetable_to_pdf(section_id)
